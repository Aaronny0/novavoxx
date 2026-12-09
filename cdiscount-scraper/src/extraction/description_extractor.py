"""Extraction of product descriptions and commercial highlights."""

from __future__ import annotations

from typing import Any

from bs4 import BeautifulSoup

from src.utils.helpers import deduplicate_preserve_order


def extract_descriptions(
    soup: BeautifulSoup,
    product_ld: dict[str, Any] | None,
) -> tuple[str | None, str | None, str | None, list[str]]:
    """Return (short_description, long_description, summary, highlights)."""
    short_desc: str | None = None
    if product_ld and product_ld.get("description"):
        short_desc = str(product_ld["description"]).strip()
    else:
        meta_desc = soup.select_one('meta[name="description"]')
        if meta_desc and meta_desc.get("content"):
            short_desc = str(meta_desc["content"]).strip()

    long_el = soup.select_one('[data-e2e="product-descriptive-marketing"] .PanelContent')
    long_desc = long_el.get_text("\n", strip=True) if long_el else None

    raw_highlights = [
        li.get_text(" ", strip=True)
        for li in soup.select('[data-e2e="product-strengths"] ul li')
        if li.get_text(strip=True)
    ]
    highlights = deduplicate_preserve_order(raw_highlights)
    summary = " | ".join(highlights) if highlights else short_desc

    return short_desc, long_desc, summary, highlights
