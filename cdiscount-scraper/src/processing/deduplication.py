"""Progressive product deduplication without blind name-based merging."""

from __future__ import annotations

from dataclasses import dataclass

from src.processing.validation import ProductRecord


@dataclass(frozen=True)
class DeduplicationMatch:
    """Result of comparing an incoming product against existing index entries."""

    matched_product_id: int | None
    matched_by: str | None  # "source_id", "canonical_url", "manufacturer_reference", or None
    conflict_reason: str | None = None


class DeduplicationIndex:
    """In-memory index for progressive product matching."""

    def __init__(self) -> None:
        self.by_source_id: dict[str, int] = {}
        self.by_canonical_url: dict[str, int] = {}
        self.by_manufacturer_ref: dict[tuple[str, str], int] = {}

    def register(
        self,
        product_id: int,
        *,
        source_id: str | None,
        canonical_url: str | None,
        brand: str | None,
        manufacturer_reference: str | None,
    ) -> None:
        if source_id:
            self.by_source_id[source_id.lower()] = product_id
        if canonical_url:
            self.by_canonical_url[canonical_url.lower()] = product_id
        if brand and manufacturer_reference:
            self.by_manufacturer_ref[(brand.lower(), manufacturer_reference.lower())] = product_id

    def find_match(self, product: ProductRecord) -> DeduplicationMatch:
        """Match progressively: source_id -> canonical_url -> (brand, manufacturer_reference)."""
        sid_match = (
            self.by_source_id.get(product.source_id.lower())
            if product.source_id
            else None
        )
        url_match = (
            self.by_canonical_url.get(product.canonical_url.lower())
            if product.canonical_url
            else None
        )

        if sid_match is not None and url_match is not None and sid_match != url_match:
            return DeduplicationMatch(
                matched_product_id=None,
                matched_by=None,
                conflict_reason=(
                    f"Conflit source_id ({product.source_id} -> {sid_match}) "
                    f"vs canonical_url ({product.canonical_url} -> {url_match})"
                ),
            )

        if sid_match is not None:
            return DeduplicationMatch(matched_product_id=sid_match, matched_by="source_id")
        if url_match is not None:
            return DeduplicationMatch(matched_product_id=url_match, matched_by="canonical_url")

        if product.brand and product.manufacturer_reference:
            mref_match = self.by_manufacturer_ref.get(
                (product.brand.lower(), product.manufacturer_reference.lower())
            )
            if mref_match is not None:
                return DeduplicationMatch(
                    matched_product_id=mref_match,
                    matched_by="manufacturer_reference",
                )

        return DeduplicationMatch(matched_product_id=None, matched_by=None)
