"""Progress bar wrapper using tqdm."""

from __future__ import annotations

from collections.abc import Iterable
from typing import TypeVar

from tqdm import tqdm

T = TypeVar("T")


def track_progress(items: Iterable[T], *, desc: str, total: int | None = None) -> Iterable[T]:
    """Wrap an iterable with a clean tqdm progress bar."""
    return tqdm(items, desc=desc, total=total, unit="produit", ncols=90)
