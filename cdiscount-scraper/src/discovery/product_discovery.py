"""Product URL discovery from Cdiscount category pages (decoupled from extraction)."""

from __future__ import annotations

import logging
from dataclasses import dataclass

from bs4 import BeautifulSoup
from playwright.sync_api import Page, TimeoutError as PlaywrightTimeoutError

from src.browser.navigation import navigate_safely
from src.discovery.pagination import extract_next_page_url
from src.utils.urls import extract_source_id_from_url, is_product_url, normalize_url

logger = logging.getLogger("cdiscount_scraper.discovery.products")


@dataclass(frozen=True)
class DiscoveredProductLink:
    """Product URL and lightweight listing metadata discovered on a category page."""

    source_id: str | None
    url: str
    listing_title: str | None
    category_url: str
    page_number: int


def extract_product_links_from_html(
    html: str,
    category_url: str,
    page_number: int,
) -> list[DiscoveredProductLink]:
    """Parse product card links from category listing HTML."""
    soup = BeautifulSoup(html, "lxml")
    container = soup.select_one('[data-e2e="search-result-block"]')
    if not container:
        return []

    links: list[DiscoveredProductLink] = []
    for anchor in container.find_all("a", href=True):
        if not anchor.select_one('article[data-e2e="offer-item"]'):
            continue
        clean_url = normalize_url(str(anchor["href"]))
        if not is_product_url(clean_url):
            continue
        title_el = anchor.select_one('h3[data-e2e="lplr-title"]')
        title = title_el.get_text(" ", strip=True) if title_el else None
        links.append(
            DiscoveredProductLink(
                source_id=extract_source_id_from_url(clean_url),
                url=clean_url,
                listing_title=title,
                category_url=category_url,
                page_number=page_number,
            )
        )
    return links


def discover_products_in_category(
    page: Page,
    category_url: str,
    *,
    limit: int | None = None,
    max_pages: int = 5,
    delay_seconds: float = 2.5,
    timeout_ms: int = 30000,
) -> list[DiscoveredProductLink]:
    """Discover unique product links across paginated category pages up to `limit` and `max_pages`."""
    discovered: list[DiscoveredProductLink] = []
    seen_urls: set[str] = set()
    visited_pages: set[str] = set()

    current_url: str | None = normalize_url(category_url)
    page_number = 1

    while current_url and page_number <= max_pages:
        if current_url in visited_pages:
            break
        visited_pages.add(current_url)

        navigate_safely(
            page,
            current_url,
            timeout_ms=timeout_ms,
            delay_seconds=delay_seconds if page_number > 1 else 0.0,
        )
        try:
            page.locator(
                '[data-e2e="search-result-block"] article[data-e2e="offer-item"]'
            ).first.wait_for(state="attached", timeout=15000)
        except PlaywrightTimeoutError:
            logger.warning("Aucun produit détecté sur %s", current_url)
            break

        html = page.content()
        page_links = extract_product_links_from_html(html, category_url, page_number)
        added = 0
        for item in page_links:
            if item.url not in seen_urls:
                seen_urls.add(item.url)
                discovered.append(item)
                added += 1
                if limit is not None and len(discovered) >= limit:
                    logger.info("Limite de %d produits atteinte.", limit)
                    return discovered

        logger.info(
            "Page %d (%s) : %d nouveaux produits (total %d).",
            page_number,
            current_url,
            added,
            len(discovered),
        )
        current_url = extract_next_page_url(html, current_url, visited_pages)
        page_number += 1

    return discovered
