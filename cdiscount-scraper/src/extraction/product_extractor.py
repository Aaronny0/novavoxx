"""Orchestrates hydration and full extraction of a Cdiscount product page."""

from __future__ import annotations

import json
import re
from typing import Any

from bs4 import BeautifulSoup
from playwright.sync_api import Page, TimeoutError as PlaywrightTimeoutError

from src.browser.navigation import AccessBlockedError, navigate_safely
from src.extraction.description_extractor import extract_descriptions
from src.extraction.image_extractor import extract_images
from src.extraction.specifications_extractor import extract_specifications
from src.processing.normalization import normalize_product
from src.processing.validation import ProductRecord, validate_product
from src.utils.helpers import utc_now_iso
from src.utils.urls import extract_source_id_from_url, normalize_url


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


def hydrate_product_page(page: Page) -> None:
    """Expand collapsed <details> panels and click 'Voir plus d'informations' if present."""
    for selector in (
        'details[data-e2e="product-descriptive-marketing"]',
        'details[data-e2e="product-description-block"]',
    ):
        details = page.locator(selector).first
        try:
            if details.count() > 0 and details.get_attribute("open") is None:
                summary = details.locator("summary").first
                summary.scroll_into_view_if_needed(timeout=3000)
                summary.click(timeout=3000)
                page.wait_for_timeout(450)
        except PlaywrightTimeoutError:
            pass

    spec_block = page.locator('[data-e2e="product-description-block"]').first
    try:
        see_more = spec_block.get_by_role("button", name=re.compile(r"voir plus", re.IGNORECASE))
        if see_more.count() > 0 and see_more.first.is_visible(timeout=2000):
            see_more.first.scroll_into_view_if_needed(timeout=3000)
            see_more.first.click(timeout=3000)
            page.wait_for_timeout(550)
    except PlaywrightTimeoutError:
        pass


def extract_product_from_html(html: str, source_url: str, *, errors: list[str] | None = None) -> ProductRecord:
    """Parse rendered product HTML into a normalized, validated ProductRecord."""
    collected_at = utc_now_iso()
    err_list = list(errors or [])
    soup = BeautifulSoup(html, "lxml")
    product_ld, breadcrumbs_ld = parse_json_ld(soup)

    canonical_el = soup.select_one('link[rel="canonical"]')
    canonical_url = (
        normalize_url(str(canonical_el["href"]))
        if canonical_el and canonical_el.get("href")
        else None
    )

    h1_el = soup.select_one('h1[data-e2e="title"]')
    name = h1_el.get_text(" ", strip=True) if h1_el else None
    if not name and product_ld and product_ld.get("name"):
        name = str(product_ld["name"]).strip()

    bc_els = soup.select(
        '[data-e2e="breadcrumb"] ol li a, [data-e2e="breadcrumb"] ol li span[aria-current="page"]'
    )
    categories_path = (
        [el.get_text(" ", strip=True) for el in bc_els if el.get_text(strip=True)]
        if bc_els
        else breadcrumbs_ld
    )

    short_desc, long_desc, summary, highlights = extract_descriptions(soup, product_ld)
    specifications = extract_specifications(soup)
    images = extract_images(soup, product_ld)

    spec_lookup = {s.name.lower(): s.value for s in specifications}
    brand: str | None = None
    if product_ld and isinstance(product_ld.get("brand"), dict):
        b_name = product_ld["brand"].get("name")
        if b_name:
            brand = str(b_name).strip()
    if not brand:
        brand = spec_lookup.get("marque")

    manufacturer = spec_lookup.get("fabricant - nom et raison sociale") or brand
    manufacturer_ref = spec_lookup.get("m-pid") or spec_lookup.get("référence")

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

    source_id = (
        str(product_ld["sku"]).strip().lower()
        if product_ld and product_ld.get("sku")
        else extract_source_id_from_url(source_url)
    )
    gtin = str(product_ld["gtin"]).strip() if product_ld and product_ld.get("gtin") else None

    record = ProductRecord(
        source_id=source_id,
        commercial_reference=source_id,
        manufacturer_reference=manufacturer_ref,
        gtin=gtin,
        source_url=normalize_url(source_url),
        canonical_url=canonical_url,
        first_seen_at=collected_at,
        last_seen_at=collected_at,
        name=name,
        brand=brand,
        manufacturer=manufacturer,
        categories_path=categories_path,
        availability=availability,
        price=price,
        price_currency=price_currency,
        short_description=short_desc,
        long_description=long_desc,
        summary=summary,
        highlights=highlights,
        specifications=specifications,
        images=images,
        collected_at=collected_at,
        errors=err_list,
    )
    return validate_product(normalize_product(record))


def scrape_product(
    page: Page,
    url: str,
    *,
    timeout_ms: int = 30000,
    delay_seconds: float = 2.5,
) -> ProductRecord:
    """Navigate to a product URL, hydrate dynamic sections, and extract ProductRecord."""
    errors: list[str] = []
    try:
        navigate_safely(page, url, timeout_ms=timeout_ms, delay_seconds=delay_seconds)
    except AccessBlockedError:
        raise

    try:
        page.locator('h1[data-e2e="title"]').first.wait_for(state="visible", timeout=15000)
    except PlaywrightTimeoutError:
        errors.append("Timeout sur h1[data-e2e='title']")

    hydrate_product_page(page)
    return extract_product_from_html(page.content(), url, errors=errors)
