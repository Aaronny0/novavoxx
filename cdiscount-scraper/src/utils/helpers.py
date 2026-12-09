"""General-purpose helpers (deduplication, timestamps, safe filenames)."""

from __future__ import annotations

import re
from datetime import datetime, timezone


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat()


def deduplicate_preserve_order(items: list[str]) -> list[str]:
    """Return list with duplicate strings removed while preserving first-seen order."""
    seen: set[str] = set()
    result: list[str] = []
    for item in items:
        if item not in seen:
            seen.add(item)
            result.append(item)
    return result


def safe_slug(value: str, fallback: str = "unknown") -> str:
    """Sanitize an identifier for safe filesystem directory/file names."""
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "_", value.strip())
    return cleaned.strip("_") or fallback
