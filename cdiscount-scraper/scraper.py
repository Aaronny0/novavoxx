"""CLI entry point for the Cdiscount catalog scraper."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from config.logging_config import setup_logging
from config.settings import get_settings
from src.browser.browser_manager import BrowserManager
from src.browser.navigation import AccessBlockedError, navigate_safely
from src.discovery.category_discovery import discover_categories
from src.discovery.product_discovery import discover_products_in_category
from src.extraction.product_extractor import scrape_product
from src.monitoring.progress import track_progress
from src.monitoring.reports import (
    export_catalog_csv,
    export_catalog_json,
    export_catalog_xlsx,
    generate_report,
)
from src.storage.image_storage import download_product_images
from src.storage.product_repository import ProductRepository

DEFAULT_CATEGORY_URL = (
    "https://www.cdiscount.com/informatique/ordinateurs-pc-portables/"
    "pc-portable-bureautique/l-1070904.html"
)


def cmd_check_install() -> int:
    """Verify Python packages, directories, and Playwright Chromium availability."""
    settings = get_settings()
    import bs4
    import httpx
    import lxml
    import PIL
    import playwright
    import pydantic

    print("Vérification de l'installation :")
    print(f"  - Python       : {sys.version.split()[0]}")
    print(f"  - BeautifulSoup: {bs4.__version__}")
    print(f"  - HTTPX        : {httpx.__version__}")
    print(f"  - Pydantic     : {pydantic.__version__}")
    print(f"  - Pillow       : {PIL.__version__}")
    print(f"  - Playwright   : {playwright.__package__}")
    print(f"  - Base SQLite  : {settings.database_path}")
    print(f"  - Dossier imgs : {settings.images_dir}")
    ProductRepository(settings.database_path)
    print("Installation OK.")
    return 0


def cmd_test_connection() -> int:
    """Test opening Cdiscount homepage in Playwright."""
    settings = get_settings()
    setup_logging(settings.logs_dir, settings.log_level)
    manager = BrowserManager(settings)
    with manager.session() as page:
        resp = navigate_safely(page, settings.base_url, timeout_ms=settings.navigation_timeout_ms)
        status = resp.status if resp else None
        print(f"Connexion réussie : HTTP {status} | Titre : {page.title()}")
    return 0


def cmd_inspect_category(category_url: str, max_pages: int, limit: int) -> int:
    """Inspect a category page and list discovered product URLs without scraping details."""
    settings = get_settings()
    setup_logging(settings.logs_dir, settings.log_level)
    repo = ProductRepository(settings.database_path)
    manager = BrowserManager(settings)

    with manager.session() as page:
        navigate_safely(page, settings.base_url, timeout_ms=settings.navigation_timeout_ms)
        links = discover_products_in_category(
            page,
            category_url,
            limit=limit,
            max_pages=max_pages,
            delay_seconds=settings.request_delay_seconds,
            timeout_ms=settings.navigation_timeout_ms,
        )
        repo.upsert_category(name=category_url, url=category_url, crawl_status="inspected", last_page_crawled=1)

    print(f"{len(links)} produits découverts :")
    for item in links:
        print(f"  - [{item.source_id}] {item.listing_title or 'Sans titre'} -> {item.url}")
    return 0


def cmd_inspect_product(product_url: str) -> int:
    """Inspect a single product page and print extracted JSON without saving."""
    settings = get_settings()
    setup_logging(settings.logs_dir, settings.log_level)
    manager = BrowserManager(settings)
    with manager.session() as page:
        navigate_safely(page, settings.base_url, timeout_ms=settings.navigation_timeout_ms)
        product = scrape_product(
            page,
            product_url,
            timeout_ms=settings.navigation_timeout_ms,
            delay_seconds=settings.request_delay_seconds,
        )
    print(json.dumps(product.model_dump(), ensure_ascii=False, indent=2))
    return 0


def cmd_collect(
    category_url: str,
    *,
    limit: int,
    max_pages: int,
    resume: bool,
    download_images: bool,
    refresh: bool,
) -> int:
    """Discover and extract products from a category into SQLite + optional image download."""
    settings = get_settings()
    logger = setup_logging(settings.logs_dir, settings.log_level)
    repo = ProductRepository(settings.database_path)
    manager = BrowserManager(settings)

    consecutive_errors = 0
    collected_count = 0
    skipped_count = 0

    with manager.session() as page:
        navigate_safely(page, settings.base_url, timeout_ms=settings.navigation_timeout_ms)
        links = discover_products_in_category(
            page,
            category_url,
            limit=limit,
            max_pages=max_pages,
            delay_seconds=settings.request_delay_seconds,
            timeout_ms=settings.navigation_timeout_ms,
        )
        repo.upsert_category(
            name=category_url,
            url=category_url,
            crawl_status="in_progress",
            last_page_crawled=max(1, max((l.page_number for l in links), default=1)),
        )

        for link in track_progress(links, desc="Collecte produits", total=len(links)):
            if resume and not refresh and repo.has_product_url_or_id(link.source_id, link.url):
                skipped_count += 1
                continue

            try:
                product = scrape_product(
                    page,
                    link.url,
                    timeout_ms=settings.navigation_timeout_ms,
                    delay_seconds=settings.request_delay_seconds,
                )
                if download_images:
                    product = download_product_images(
                        product,
                        settings.images_dir,
                        timeout_seconds=settings.image_timeout_seconds,
                        allowed_hosts=settings.allowed_image_hosts,
                    )
                repo.upsert_product(product)
                repo.record_crawl_history(link.url, "product", "success")
                collected_count += 1
                consecutive_errors = 0
            except AccessBlockedError as exc:
                repo.record_crawl_history(link.url, "product", "blocked", str(exc))
                logger.error("Blocage détecté, arrêt propre de la collecte : %s", exc)
                break
            except Exception as exc:
                consecutive_errors += 1
                repo.record_crawl_history(link.url, "product", "error", str(exc))
                logger.error("Erreur sur %s : %s", link.url, exc)
                if consecutive_errors >= settings.max_consecutive_errors:
                    logger.error(
                        "Arrêt automatique après %d erreurs consécutives.",
                        consecutive_errors,
                    )
                    break

        repo.upsert_category(
            name=category_url,
            url=category_url,
            crawl_status="completed" if consecutive_errors == 0 else "interrupted",
            last_page_crawled=max(1, max((l.page_number for l in links), default=1)),
        )

    print(
        f"Collecte terminée : {collected_count} produits enregistrés/mis à jour, "
        f"{skipped_count} déjà présents ignorés."
    )
    return 0


def cmd_list_categories() -> int:
    """Discover and save main categories from Cdiscount navigation."""
    settings = get_settings()
    setup_logging(settings.logs_dir, settings.log_level)
    repo = ProductRepository(settings.database_path)
    manager = BrowserManager(settings)

    with manager.session() as page:
        categories = discover_categories(
            page, settings.base_url, timeout_ms=settings.navigation_timeout_ms
        )
    for cat in categories:
        repo.upsert_category(name=cat.name, url=cat.url)
        print(f"  - {cat.name} -> {cat.url}")
    print(f"Total : {len(categories)} catégories enregistrées.")
    return 0


def cmd_export(fmt: str, category: str | None, output: Path | None) -> int:
    """Export collected products to JSON or CSV."""
    settings = get_settings()
    repo = ProductRepository(settings.database_path)
    if fmt == "json":
        target = output or (settings.exports_dir / "catalogue.json")
        count = export_catalog_json(repo, target, category_filter=category)
    elif fmt == "xlsx":
        target = output or (settings.exports_dir / "catalogue.xlsx")
        count = export_catalog_xlsx(repo, target, category_filter=category)
    else:
        target = output or (settings.exports_dir / "catalogue.csv")
        count = export_catalog_csv(repo, target, category_filter=category)
    print(f"Export {fmt.upper()} terminé : {count} produits -> {target}")
    return 0


def cmd_stats() -> int:
    """Print database statistics."""
    settings = get_settings()
    repo = ProductRepository(settings.database_path)
    stats = repo.get_stats()
    print(json.dumps(stats, ensure_ascii=False, indent=2))
    return 0


def cmd_report(output: Path | None) -> int:
    """Generate Markdown report in data/exports/."""
    settings = get_settings()
    repo = ProductRepository(settings.database_path)
    target = output or (settings.exports_dir / "rapport_collecte.md")
    stats = generate_report(repo, target)
    print(f"Rapport généré : {target}")
    print(json.dumps(stats, ensure_ascii=False, indent=2))
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="scraper.py",
        description="Scraper professionnel du catalogue Cdiscount (mode contrôlé).",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("check-install", help="Vérifier Python, bibliothèques et base SQLite.")
    sub.add_parser("test-connection", help="Tester l'accès à Cdiscount via Playwright.")
    sub.add_parser("list-categories", help="Découvrir les catégories accessibles.")

    p_cat = sub.add_parser("inspect-category", help="Lister les URLs produits d'une catégorie.")
    p_cat.add_argument("--url", default=DEFAULT_CATEGORY_URL, help="URL de la catégorie.")
    p_cat.add_argument("--limit", type=int, default=10, help="Nombre maximal de liens à lister.")
    p_cat.add_argument("--max-pages", type=int, default=2, help="Nombre maximal de pages à parcourir.")

    p_prod = sub.add_parser("inspect-product", help="Inspecter une fiche produit sans enregistrer.")
    p_prod.add_argument("--url", required=True, help="URL de la fiche produit.")

    p_collect = sub.add_parser("collect", help="Collecter une catégorie limitée en base SQLite.")
    p_collect.add_argument("--url", default=DEFAULT_CATEGORY_URL, help="URL de la catégorie.")
    p_collect.add_argument("--limit", type=int, default=5, help="Nombre maximal de produits (défaut: 5).")
    p_collect.add_argument("--max-pages", type=int, default=2, help="Pages max à explorer.")
    p_collect.add_argument("--no-resume", action="store_true", help="Ne pas ignorer les produits déjà collectés.")
    p_collect.add_argument("--refresh", action="store_true", help="Actualiser les produits déjà enregistrés.")
    p_collect.add_argument("--no-images", action="store_true", help="Ne pas télécharger les images.")

    p_exp = sub.add_parser("export", help="Exporter le catalogue en JSON, CSV ou Excel (xlsx).")
    p_exp.add_argument("--format", choices=["json", "csv", "xlsx"], default="json", help="Format d'export.")
    p_exp.add_argument("--category", default=None, help="Filtrer par nom de catégorie.")
    p_exp.add_argument("--output", type=Path, default=None, help="Chemin du fichier de sortie.")

    sub.add_parser("stats", help="Afficher les statistiques de la base.")

    p_rep = sub.add_parser("report", help="Générer un rapport Markdown de collecte.")
    p_rep.add_argument("--output", type=Path, default=None, help="Chemin du rapport.")

    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()

    if args.command == "check-install":
        return cmd_check_install()
    if args.command == "test-connection":
        return cmd_test_connection()
    if args.command == "list-categories":
        return cmd_list_categories()
    if args.command == "inspect-category":
        return cmd_inspect_category(args.url, args.max_pages, args.limit)
    if args.command == "inspect-product":
        return cmd_inspect_product(args.url)
    if args.command == "collect":
        return cmd_collect(
            args.url,
            limit=args.limit,
            max_pages=args.max_pages,
            resume=not args.no_resume,
            download_images=not args.no_images,
            refresh=args.refresh,
        )
    if args.command == "export":
        return cmd_export(args.format, args.category, args.output)
    if args.command == "stats":
        return cmd_stats()
    if args.command == "report":
        return cmd_report(args.output)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
