"""URL normalization, validation, and identifier extraction helpers."""

from __future__ import annotations

import re
from urllib.parse import urljoin, urlparse, urlunparse

DEFAULT_BASE_URL = "https://www.cdiscount.com/"


def normalize_url(raw_url: str, base_url: str = DEFAULT_BASE_URL) -> str:
    """Convert relative/protocol-relative URLs to canonical HTTPS URLs without fragments/tracking."""
    cleaned = raw_url.strip()
    if cleaned.startswith("//"):
        cleaned = f"https:{cleaned}"
    joined = urljoin(base_url, cleaned)
    parsed = urlparse(joined)
    scheme = "https" if parsed.scheme in {"http", "https"} else parsed.scheme
    return urlunparse((scheme, parsed.netloc.lower(), parsed.path, "", "", ""))


def is_allowed_cdiscount_url(url: str, allowed_hosts: tuple[str, ...] = ("www.cdiscount.com", "cdiscount.com")) -> bool:
    """Return True if URL belongs to an authorized Cdiscount domain."""
    parsed = urlparse(url)
    return parsed.scheme in {"http", "https"} and parsed.netloc.lower() in allowed_hosts


def is_product_url(url: str) -> bool:
    """Check whether URL matches Cdiscount's observed /f-<cat>-<sku>.html product pattern."""
    return bool(re.search(r"/f-\d+-[a-zA-Z0-9_-]+\.html$", urlparse(url).path))


def is_category_url(url: str) -> bool:
    """Check whether URL matches Cdiscount's observed /l-<id>.html or /v-<id>.html category pattern."""
    return bool(re.search(r"/(?:l|v)-\d+(?:-\d+)?\.html$", urlparse(url).path))


def extract_source_id_from_url(url: str) -> str | None:
    """Extract Cdiscount product SKU from /f-<cat>-<sku>.html."""
    match = re.search(r"/f-\d+-([a-zA-Z0-9_-]+)\.html", urlparse(url).path)
    return match.group(1).lower() if match else None


def build_category_page_url(category_url: str, page_number: int) -> str:
    """Build Cdiscount paginated category URL (/l-1070904.html -> /l-1070904-2.html)."""
    clean = normalize_url(category_url)
    if page_number <= 1:
        return re.sub(r"(/l-\d+)(?:-\d+)?\.html$", r"\1.html", clean)
    return re.sub(r"(/l-\d+)(?:-\d+)?\.html$", rf"\1-{page_number}.html", clean)
