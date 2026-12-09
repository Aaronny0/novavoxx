"""Phase 2 minimal prototype for Cdiscount product extraction.

Discovers 5 product URLs from an authorized category page (or uses provided URLs),
opens each product page in Playwright, hydrates expandable description/spec blocks,
extracts structured fields using observed selectors + JSON-LD, validates with Pydantic,
and saves the results to data/exports/prototype_products.json.
"""

from __future__ import annotations

import argparse
import json
import re
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urljoin, urlparse, urlunparse

from bs4 import BeautifulSoup
from playwright.sync_api import Page, TimeoutError as PlaywrightTimeoutError, sync_playwright
from pydantic import BaseModel, Field

DEFAULT_CATEGORY_URL = (
    "https://www.cdiscount.com/informatique/ordinateurs-pc-portables/"
    "pc-portable-bureautique/l-1070904.html"
)
OUTPUT_PATH = Path(__file__).resolve().parent / "data" / "exports" / "prototype_products.json"


class ProductSpecification(BaseModel):
    section: str | None = None
    name: str
    value: str


class ProductImage(BaseModel):
    url: str
    is_primary: bool
    position: int


class PrototypeProduct(BaseModel):
    source_id: str | None = None
    gtin: str | None = None
    name: str | None = None
    brand: str | None = None
    categories: list[str] = Field(default_factory=list)
    price: str | None = None
    price_currency: str | None = None
    availability: str | None = None
    short_description: str | None = None
    highlights: list[str] = Field(default_factory=list)
    long_description: str | None = None
    specifications: list[ProductSpecification] = Field(default_factory=list)
    images: list[ProductImage] = Field(default_factory=list)
    source_url: str
    canonical_url: str | None = None
    collected_at: str
    errors: list[str] = Field(default_factory=list)


def normalize_url(raw_url: str, base_url: str = "https://www.cdiscount.com/") -> str:
    """Normalize protocol-relative URLs and strip tracking fragments/query."""
    joined = urljoin(base_url, raw_url.strip())
    parsed = urlparse(joined)
    return urlunparse((parsed.scheme, parsed.netloc, parsed.path, "", "", ""))


def extract_source_id_from_url(url: str) -> str | None:
    """Extract Cdiscount SKU from /f-<cat>-<sku>.html URL pattern."""
    match = re.search(r"/f-\d+-([a-zA-Z0-9_-]+)\.html", url)
    return match.group(1) if match else None


def dismiss_cookie_banner(page: Page) -> None:
    """Close TrustCommander cookie banner if it appears."""
    btn = page.locator("#footer_tc_privacy_button_3")
    try:
        if btn.is_visible(timeout=2500):
            btn.click(timeout=2500)
            page.wait_for_timeout(400)
    except PlaywrightTimeoutError:
        pass


def check_for_access_block(page: Page, status_code: int | None) -> str | None:
    """Detect HTTP errors or anti-bot / CAPTCHA gates without attempting bypass."""
    if status_code is not None and status_code >= 400:
        return f"HTTP {status_code} on {page.url}"
    title = (page.title() or "").lower()
    body_text = ""
    try:
        body_text = (page.locator("body").inner_text(timeout=2000) or "")[:1500].lower()
    except Exception:
        pass
    block_markers = (
        "captcha",
        "verify you are human",
        "êtes-vous humain",
        "access denied",
        "datadome",
        "cloudflare",
    )
    for marker in block_markers:
        if marker in title or marker in body_text:
            return f"Access gate detected ({marker}) on {page.url}"
    return None


def discover_product_urls(page: Page, category_url: str, limit: int = 5) -> list[str]:
    """Collect up to `limit` unique product URLs from a category listing page."""
    resp = page.goto(category_url, wait_until="domcontentloaded", timeout=30000)
    dismiss_cookie_banner(page)
    block = check_for_access_block(page, resp.status if resp else None)
    if block:
        raise RuntimeError(block)

    page.locator('[data-e2e="search-result-block"] article[data-e2e="offer-item"]').first.wait_for(
        state="attached", timeout=15000
    )

    hrefs = page.eval_on_selector_all(
        '[data-e2e="search-result-block"] a:has(article[data-e2e="offer-item"])',
        "els => els.map(el => el.getAttribute('href')).filter(Boolean)",
    )
    urls: list[str] = []
    seen: set[str] = set()
    for href in hrefs:
        clean = normalize_url(href)
        if "/f-" in clean and clean not in seen:
            seen.add(clean)
            urls.append(clean)
            if len(urls) >= limit:
                break
    return urls


def hydrate_product_details(page: Page) -> None:
    """Expand collapsed <details> blocks and click 'Voir plus d'informations'."""
    for selector in (
        'details[data-e2e="product-descriptive-marketing"]',
        'details[data-e2e="product-description-block"]',
    ):
        details = page.locator(selector).first
        try:
            if details.count() > 0:
                is_open = details.get_attribute("open") is not None
                if not is_open:
                    summary = details.locator("summary").first
                    summary.scroll_into_view_if_needed(timeout=3000)
                    summary.click(timeout=3000)
                    page.wait_for_timeout(500)
        except PlaywrightTimeoutError:
            pass

    spec_block = page.locator('[data-e2e="product-description-block"]').first
    try:
        see_more = spec_block.get_by_role("button", name=re.compile(r"voir plus", re.IGNORECASE))
        if see_more.count() > 0 and see_more.first.is_visible(timeout=2000):
            see_more.first.scroll_into_view_if_needed(timeout=3000)
            see_more.first.click(timeout=3000)
            page.wait_for_timeout(600)
    except PlaywrightTimeoutError:
        pass


def parse_json_ld(soup: BeautifulSoup) -> tuple[dict[str, Any] | None, list[str]]:
    """Extract Product and BreadcrumbList JSON-LD blocks."""
    product_ld: dict[str, Any] | None = None
    breadcrumbs: list[str] = []

    for script in soup.find_all("script", attrs={"type": "application/ld+json"}):
        raw = script.string or script.get_text()
        if not raw:
            continue
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            continue

        items = data if isinstance(data, list) else [data]
        for item in items:
            if not isinstance(item, dict):
                continue
            item_type = str(item.get("@type", "")).lower()
            if item_type == "product" and product_ld is None:
                product_ld = item
            elif item_type == "breadcrumblist" and not breadcrumbs:
                for elem in item.get("itemListElement", []):
                    if isinstance(elem, dict):
                        name = elem.get("name") or (
                            elem.get("item", {}).get("name")
                            if isinstance(elem.get("item"), dict)
                            else None
                        )
                        if name:
                            breadcrumbs.append(str(name).strip())

    return product_ld, breadcrumbs


def extract_specifications(soup: BeautifulSoup) -> list[ProductSpecification]:
    """Extract specification tables from hydrated product-description-block."""
    specs: list[ProductSpecification] = []
    block = soup.select_one('[data-e2e="product-description-block"] .PanelContent')
    if not block:
        return specs

    for table in block.find_all("table"):
        section_title: str | None = None
        prev = table.find_previous_sibling()
        if prev is not None:
            txt = prev.get_text(" ", strip=True)
            if txt and len(txt) < 100:
                section_title = txt

        for row in table.find_all("tr"):
            th = row.find("th")
            td = row.find("td")
            if th and td:
                name = th.get_text(" ", strip=True)
                value = td.get_text(" ", strip=True)
                if name and value:
                    specs.append(
                        ProductSpecification(section=section_title, name=name, value=value)
                    )
    return specs


def extract_images(soup: BeautifulSoup, product_ld: dict[str, Any] | None) -> list[ProductImage]:
    """Extract deduplicated gallery image URLs from carousel DOM, with JSON-LD fallback."""
    urls: list[str] = []
    seen: set[str] = set()

    carousel = soup.select_one('[aria-label="Carrousel d\'images"]')
    if carousel:
        for img in carousel.find_all("img"):
            src = img.get("src")
            if not src:
                continue
            full_url = urljoin("https://www.cdiscount.com/", src.strip())
            # Prefer full-size carousel slides (700x700) over 115x115 thumbnails
            if "/115x115/" in full_url:
                continue
            if full_url not in seen:
                seen.add(full_url)
                urls.append(full_url)

    if not urls and product_ld:
        ld_img = product_ld.get("image")
        candidates = ld_img if isinstance(ld_img, list) else ([ld_img] if ld_img else [])
        for c in candidates:
            if isinstance(c, str):
                full_url = urljoin("https://www.cdiscount.com/", c.strip())
                if full_url not in seen:
                    seen.add(full_url)
                    urls.append(full_url)

    return [
        ProductImage(url=u, is_primary=(idx == 0), position=idx + 1)
        for idx, u in enumerate(urls)
    ]


def scrape_product_page(page: Page, url: str) -> PrototypeProduct:
    """Open a product page, hydrate dynamic panels, and extract structured data."""
    errors: list[str] = []
    collected_at = datetime.now(timezone.utc).isoformat()

    resp = page.goto(url, wait_until="domcontentloaded", timeout=30000)
    dismiss_cookie_banner(page)
    block = check_for_access_block(page, resp.status if resp else None)
    if block:
        return PrototypeProduct(
            source_id=extract_source_id_from_url(url),
            source_url=url,
            collected_at=collected_at,
            errors=[block],
        )

    try:
        page.locator('h1[data-e2e="title"]').first.wait_for(state="visible", timeout=15000)
    except PlaywrightTimeoutError:
        errors.append("Timeout waiting for h1[data-e2e='title']")

    hydrate_product_details(page)
    html = page.content()
    soup = BeautifulSoup(html, "lxml")

    product_ld, breadcrumbs_ld = parse_json_ld(soup)

    # Canonical URL
    canonical_el = soup.select_one('link[rel="canonical"]')
    canonical_url = (
        normalize_url(canonical_el["href"])
        if canonical_el and canonical_el.get("href")
        else None
    )

    # Name
    h1_el = soup.select_one('h1[data-e2e="title"]')
    name = h1_el.get_text(" ", strip=True) if h1_el else None
    if not name and product_ld and product_ld.get("name"):
        name = str(product_ld["name"]).strip()

    # Categories from DOM breadcrumb or JSON-LD
    categories: list[str] = []
    bc_links = soup.select('[data-e2e="breadcrumb"] ol li a, [data-e2e="breadcrumb"] ol li span[aria-current="page"]')
    if bc_links:
        categories = [el.get_text(" ", strip=True) for el in bc_links if el.get_text(strip=True)]
    elif breadcrumbs_ld:
        categories = breadcrumbs_ld

    # Highlights ("Points forts")
    highlights = [
        li.get_text(" ", strip=True)
        for li in soup.select('[data-e2e="product-strengths"] ul li')
        if li.get_text(strip=True)
    ]

    # Long description ("Présentation du produit")
    long_desc_el = soup.select_one('[data-e2e="product-descriptive-marketing"] .PanelContent')
    long_description = long_desc_el.get_text("\n", strip=True) if long_desc_el else None

    # Short description (JSON-LD or meta description)
    short_description: str | None = None
    if product_ld and product_ld.get("description"):
        short_description = str(product_ld["description"]).strip()
    else:
        meta_desc = soup.select_one('meta[name="description"]')
        if meta_desc and meta_desc.get("content"):
            short_description = str(meta_desc["content"]).strip()

    # Specifications
    specifications = extract_specifications(soup)

    # Brand
    brand: str | None = None
    if product_ld and isinstance(product_ld.get("brand"), dict):
        b_name = product_ld["brand"].get("name")
        if b_name:
            brand = str(b_name).strip()
    if not brand:
        for spec in specifications:
            if spec.name.lower() == "marque":
                brand = spec.value
                break

    # Offer / Price / Availability
    price: str | None = None
    price_currency: str | None = None
    availability: str | None = None
    if product_ld and isinstance(product_ld.get("offers"), dict):
        offers = product_ld["offers"]
        if offers.get("price") is not None:
            price = str(offers["price"])
        if offers.get("priceCurrency"):
            price_currency = str(offers["priceCurrency"])
        if offers.get("availability"):
            availability = str(offers["availability"])

    # IDs
    source_id = (
        str(product_ld["sku"]).strip()
        if product_ld and product_ld.get("sku")
        else extract_source_id_from_url(url)
    )
    gtin = (
        str(product_ld["gtin"]).strip()
        if product_ld and product_ld.get("gtin")
        else None
    )

    images = extract_images(soup, product_ld)

    return PrototypeProduct(
        source_id=source_id,
        gtin=gtin,
        name=name,
        brand=brand,
        categories=categories,
        price=price,
        price_currency=price_currency,
        availability=availability,
        short_description=short_description,
        highlights=highlights,
        long_description=long_description,
        specifications=specifications,
        images=images,
        source_url=url,
        canonical_url=canonical_url,
        collected_at=collected_at,
        errors=errors,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Prototype Phase 2 Cdiscount (5 produits).")
    parser.add_argument("--category-url", default=DEFAULT_CATEGORY_URL)
    parser.add_argument("--limit", type=int, default=5)
    parser.add_argument("--delay", type=float, default=2.5)
    parser.add_argument("--headless", action="store_true", help="Utiliser Chromium headless (peut recevoir HTTP 403)")
    parser.add_argument("--output", type=Path, default=OUTPUT_PATH)
    args = parser.parse_args()

    args.output.parent.mkdir(parents=True, exist_ok=True)
    results: list[dict[str, Any]] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=args.headless)
        context = browser.new_context(locale="fr-FR", viewport={"width": 1366, "height": 900})
        page = context.new_page()

        print("[0/2] Ouverture de la page d'accueil Cdiscount...")
        home_resp = page.goto("https://www.cdiscount.com/", wait_until="domcontentloaded", timeout=30000)
        dismiss_cookie_banner(page)
        home_block = check_for_access_block(page, home_resp.status if home_resp else None)
        if home_block:
            browser.close()
            raise RuntimeError(home_block)

        print(f"[1/2] Découverte de {args.limit} produits depuis : {args.category_url}")
        product_urls = discover_product_urls(page, args.category_url, limit=args.limit)
        print(f"      {len(product_urls)} URLs trouvées.")

        for idx, url in enumerate(product_urls, start=1):
            print(f"[2/2] ({idx}/{len(product_urls)}) Extraction : {url}")
            product = scrape_product_page(page, url)
            results.append(product.model_dump())
            print(
                f"      -> {product.name or 'N/A'} | marque={product.brand} | "
                f"specs={len(product.specifications)} | images={len(product.images)} | "
                f"erreurs={len(product.errors)}"
            )
            if idx < len(product_urls):
                time.sleep(args.delay)

        browser.close()

    args.output.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nExport terminé : {args.output} ({len(results)} produits)")


if __name__ == "__main__":
    main()
