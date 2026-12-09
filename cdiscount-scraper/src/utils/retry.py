"""Retry helper with exponential backoff for transient errors."""

from __future__ import annotations

import logging
import time
from collections.abc import Callable
from typing import TypeVar

T = TypeVar("T")
logger = logging.getLogger("cdiscount_scraper.retry")


def retry_call(
    fn: Callable[[], T],
    *,
    max_attempts: int = 3,
    base_delay: float = 1.5,
    retry_on: tuple[type[BaseException], ...] = (Exception,),
    description: str = "operation",
) -> T:
    """Execute `fn` up to `max_attempts` times on transient exceptions."""
    last_exc: BaseException | None = None
    for attempt in range(1, max_attempts + 1):
        try:
            return fn()
        except retry_on as exc:
            last_exc = exc
            if attempt >= max_attempts:
                break
            wait_s = base_delay * (2 ** (attempt - 1))
            logger.warning(
                "Tentative %d/%d échouée pour %s (%s). Nouvelle tentative dans %.1fs.",
                attempt,
                max_attempts,
                description,
                exc,
                wait_s,
            )
            time.sleep(wait_s)
    assert last_exc is not None
    raise last_exc
