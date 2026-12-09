"""JSON/CSV catalog exports and collection summary reports."""

from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any

from src.storage.product_repository import ProductRepository
from src.utils.helpers import utc_now_iso


def export_catalog_json(
    repo: ProductRepository,
    output_path: Path,
    *,
    category_filter: str | None = None,
) -> int:
    """Export products with structured specifications and images to JSON."""
    products = repo.fetch_products(category_filter=category_filter)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    payload = [p.model_dump() for p in products]
    output_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return len(products)


def export_catalog_csv(
    repo: ProductRepository,
    output_path: Path,
    *,
    category_filter: str | None = None,
) -> int:
    """Export flattened products to Excel-compatible UTF-8-SIG CSV."""
    products = repo.fetch_products(category_filter=category_filter)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    fieldnames = [
        "internal_id",
        "source_id",
        "gtin",
        "manufacturer_reference",
        "name",
        "brand",
        "manufacturer",
        "category",
        "subcategory",
        "price",
        "price_currency",
        "availability",
        "short_description",
        "highlights",
        "specs_count",
        "primary_image_url",
        "primary_image_local_path",
        "images_count",
        "source_url",
        "canonical_url",
        "validation_status",
        "image_download_status",
        "last_seen_at",
    ]

    with output_path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames, delimiter=";")
        writer.writeheader()
        for p in products:
            primary_img = next((im for im in p.images if im.is_primary), p.images[0] if p.images else None)
            writer.writerow(
                {
                    "internal_id": p.internal_id,
                    "source_id": p.source_id or "",
                    "gtin": p.gtin or "",
                    "manufacturer_reference": p.manufacturer_reference or "",
                    "name": p.name or "",
                    "brand": p.brand or "",
                    "manufacturer": p.manufacturer or "",
                    "category": p.category or "",
                    "subcategory": p.subcategory or "",
                    "price": p.price or "",
                    "price_currency": p.price_currency or "",
                    "availability": p.availability or "",
                    "short_description": p.short_description or "",
                    "highlights": " | ".join(p.highlights),
                    "specs_count": len(p.specifications),
                    "primary_image_url": primary_img.original_url if primary_img else "",
                    "primary_image_local_path": primary_img.local_path or "" if primary_img else "",
                    "images_count": len(p.images),
                    "source_url": p.source_url,
                    "canonical_url": p.canonical_url or "",
                    "validation_status": p.validation_status,
                    "image_download_status": p.image_download_status,
                    "last_seen_at": p.last_seen_at or "",
                }
            )
    return len(products)


def generate_report(repo: ProductRepository, output_path: Path) -> dict[str, Any]:
    """Generate a Markdown collection report and return raw statistics."""
    stats = repo.get_stats()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    report_lines = [
        "# Rapport de collecte Cdiscount",
        "",
        f"- **Généré le (UTC)** : `{utc_now_iso()}`",
        f"- **Produits enregistrés** : {stats['total_products']}",
        f"  - Valides : {stats['valid_products']}",
        f"  - Partiels : {stats['partial_products']}",
        f"- **Caractéristiques techniques** : {stats['total_specifications']}",
        f"- **Images référencées** : {stats['total_images']}",
        f"  - Téléchargées et vérifiées : {stats['downloaded_images']}",
        f"  - En échec : {stats['failed_images']}",
        f"- **Catégories enregistrées** : {stats['categories_count']}",
        f"- **Conflits de dédoublonnage** : {stats['deduplication_conflicts']}",
        f"- **Erreurs d'exploration journalisées** : {stats['crawl_errors']}",
        "",
    ]
    output_path.write_text("\n".join(report_lines), encoding="utf-8")
    return stats


def _xlsx_safe(value: Any) -> Any:
    """Keep cells under Excel's 32,767-char limit and strip illegal control chars."""
    if value is None:
        return ""
    if isinstance(value, str):
        from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE

        value = ILLEGAL_CHARACTERS_RE.sub("", value)
        return value[:32000]
    return value


def export_catalog_xlsx(
    repo: ProductRepository,
    output_path: Path,
    *,
    category_filter: str | None = None,
) -> int:
    """Export the catalog to an Excel workbook with Produits / Caractéristiques / Images sheets."""
    from openpyxl import Workbook
    from openpyxl.styles import Font
    from openpyxl.utils import get_column_letter

    products = repo.fetch_products(category_filter=category_filter)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    wb = Workbook()
    ws_p = wb.active
    ws_p.title = "Produits"
    ws_s = wb.create_sheet("Caractéristiques")
    ws_i = wb.create_sheet("Images")

    product_cols = [
        "source_id", "gtin", "manufacturer_reference", "commercial_reference", "name", "brand",
        "manufacturer", "category", "subcategory", "categories_path", "price", "price_currency",
        "availability", "short_description", "highlights", "long_description", "summary",
        "specs_count", "images_count", "primary_image_local_path", "primary_image_url",
        "source_url", "canonical_url", "validation_status", "image_download_status",
        "errors", "collected_at", "last_seen_at",
    ]
    ws_p.append(product_cols)
    ws_s.append(["source_id", "product_name", "section", "name", "value", "unit"])
    ws_i.append(["source_id", "position", "is_primary", "local_path", "original_url",
                 "image_format", "width", "height", "download_status", "sha256"])

    for p in products:
        primary = next((im for im in p.images if im.is_primary), p.images[0] if p.images else None)
        row = {
            **p.model_dump(),
            "categories_path": " > ".join(p.categories_path),
            "highlights": "\n".join(p.highlights),
            "errors": " | ".join(p.errors),
            "specs_count": len(p.specifications),
            "images_count": len(p.images),
            "primary_image_local_path": primary.local_path if primary else "",
            "primary_image_url": primary.original_url if primary else "",
        }
        ws_p.append([_xlsx_safe(row.get(c)) for c in product_cols])
        for s in p.specifications:
            ws_s.append([_xlsx_safe(v) for v in (p.source_id, p.name, s.section, s.name, s.value, s.unit)])
        for im in sorted(p.images, key=lambda i: i.position):
            ws_i.append([_xlsx_safe(v) for v in (
                p.source_id, im.position, "oui" if im.is_primary else "non", im.local_path,
                im.original_url, im.image_format, im.width, im.height, im.download_status, im.sha256,
            )])

    for ws in (ws_p, ws_s, ws_i):
        for cell in ws[1]:
            cell.font = Font(bold=True)
        ws.freeze_panes = "A2"
        ws.auto_filter.ref = ws.dimensions
        for idx, col in enumerate(ws.iter_cols(min_row=1, max_row=min(ws.max_row, 200)), start=1):
            width = max((len(str(c.value)) for c in col if c.value is not None), default=8)
            ws.column_dimensions[get_column_letter(idx)].width = min(max(10, width + 2), 60)

    wb.save(output_path)
    return len(products)
