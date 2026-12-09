"""Category inventory discovery from Cdiscount navigation."""

from __future__ import annotations

import logging
from dataclasses import dataclass

from playwright.sync_api import Page, TimeoutError as PlaywrightTimeoutError

from src.browser.navigation import navigate_safely
from src.utils.urls import is_allowed_cdiscount_url, is_category_url, normalize_url

logger = logging.getLogger("cdiscount_scraper.discovery.categories")


@dataclass(frozen=True)
class DiscoveredCategory:
    """Category link discovered from Cdiscount navigation."""

    name: str
    url: str


def discover_categories(
    page: Page,
    base_url: str = "https://www.cdiscount.com/",
    *,
    timeout_ms: int = 30000,
) -> list[DiscoveredCategory]:
    """Open Cdiscount homepage and extract accessible category links from the menu."""
    navigate_safely(page, base_url, timeout_ms=timeout_ms)

    menu_btn = page.locator('button[aria-label*="Ouvrir le menu"]').first
    try:
        if menu_btn.is_visible(timeout=4000):
            menu_btn.click(timeout=3000)
            page.locator('nav[aria-label="Rayons et services"]').first.wait_for(
                state="visible", timeout=5000
            )
    except PlaywrightTimeoutError:
        logger.warning("Menu principal non ouvert, lecture des liens visibles sur la page.")

    raw_links: list[dict[str, str]] = page.eval_on_selector_all(
        'nav[aria-label="Rayons et services"] a[href], header a[href], main a[href*="/v-"], main a[href*="/l-"]',
        """els => els.map(el => ({
            text: (el.innerText || el.textContent || '').trim(),
            href: el.getAttribute('href') || ''
        }))""",
    )

    categories: list[DiscoveredCategory] = []
    seen_urls: set[str] = set()
    for item in raw_links:
        href = item.get("href", "")
        name = " ".join(item.get("text", "").split())
        if not href or not name:
            continue
        clean_url = normalize_url(href, base_url=base_url)
        if not is_allowed_cdiscount_url(clean_url) or not is_category_url(clean_url):
            continue
        if clean_url not in seen_urls:
            seen_urls.add(clean_url)
            categories.append(DiscoveredCategory(name=name, url=clean_url))

    logger.info("%d catégories uniques découvertes.", len(categories))
    return categories
