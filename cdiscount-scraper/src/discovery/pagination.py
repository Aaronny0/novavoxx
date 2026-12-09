"""Pagination parsing and loop prevention for Cdiscount category listings."""

from __future__ import annotations

from bs4 import BeautifulSoup

from src.utils.urls import normalize_url


def extract_next_page_url(
    html: str,
    current_url: str,
    visited_pages: set[str],
) -> str | None:
    """Return normalized URL for the next category page, or None if at the end / already visited."""
    soup = BeautifulSoup(html, "lxml")
    next_link = soup.select_one(
        'nav.pagination-wrapper .pagination-controls-next a.button-controls[aria-label="Suivant"]'
    )
    if not next_link:
        return None
    href = next_link.get("href")
    if not href:
        return None
    candidate = normalize_url(str(href), base_url=current_url)
    if candidate == normalize_url(current_url) or candidate in visited_pages:
        return None
    return candidate
