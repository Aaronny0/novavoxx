"""Extraction of main and gallery product image URLs."""

from __future__ import annotations

from typing import Any
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from src.processing.validation import ProductImage
from src.utils.urls import is_allowed_cdiscount_url


def extract_images(
    soup: BeautifulSoup,
    product_ld: dict[str, Any] | None,
    *,
    allowed_hosts: tuple[str, ...] = ("www.cdiscount.com", "cdiscount.com"),
) -> list[ProductImage]:
    """Extract deduplicated main and gallery image URLs from carousel DOM or JSON-LD."""
    urls: list[str] = []
    seen: set[str] = set()

    carousel = soup.select_one('[aria-label="Carrousel d\'images"]')
    if carousel:
        for img in carousel.find_all("img"):
            src = img.get("src")
            if not src:
                continue
            full_url = urljoin("https://www.cdiscount.com/", str(src).strip())
            if "/115x115/" in full_url:
                continue
            if not is_allowed_cdiscount_url(full_url, allowed_hosts=allowed_hosts):
                continue
            if full_url not in seen:
                seen.add(full_url)
                urls.append(full_url)

    if not urls and product_ld:
        ld_img = product_ld.get("image")
        candidates = ld_img if isinstance(ld_img, list) else ([ld_img] if ld_img else [])
        for c in candidates:
            if not isinstance(c, str):
                continue
            full_url = urljoin("https://www.cdiscount.com/", c.strip())
            if is_allowed_cdiscount_url(full_url, allowed_hosts=allowed_hosts) and full_url not in seen:
                seen.add(full_url)
                urls.append(full_url)

    return [
        ProductImage(original_url=u, is_primary=(idx == 0), position=idx + 1)
        for idx, u in enumerate(urls)
    ]
