"""Tests for progressive deduplication and conflict detection."""

from __future__ import annotations

from src.processing.deduplication import DeduplicationIndex
from src.processing.validation import ProductRecord
from src.utils.helpers import utc_now_iso


def test_dedup_does_not_merge_by_name_only() -> None:
    index = DeduplicationIndex()
    index.register(
        1,
        source_id="sku1",
        canonical_url="https://www.cdiscount.com/f-1-sku1.html",
        brand="HP",
        manufacturer_reference="MREF1",
    )

    same_name_diff_ids = ProductRecord(
        source_id="sku2",
        canonical_url="https://www.cdiscount.com/f-1-sku2.html",
        name="Même Nom Produit",
        source_url="https://www.cdiscount.com/f-1-sku2.html",
        collected_at=utc_now_iso(),
    )
    match = index.find_match(same_name_diff_ids)
    assert match.matched_product_id is None
    assert match.conflict_reason is None


def test_dedup_progressive_matching_and_conflict() -> None:
    index = DeduplicationIndex()
    index.register(
        10,
        source_id="sku10",
        canonical_url="https://www.cdiscount.com/f-1-sku10.html",
        brand="Lenovo",
        manufacturer_reference="82XJ",
    )
    index.register(
        20,
        source_id="sku20",
        canonical_url="https://www.cdiscount.com/f-1-sku20.html",
        brand="Acer",
        manufacturer_reference="CB315",
    )

    # Match by manufacturer_reference when source_id/url are new
    by_mref = ProductRecord(
        source_id="sku10_alt",
        canonical_url="https://www.cdiscount.com/f-1-sku10_alt.html",
        brand="Lenovo",
        manufacturer_reference="82XJ",
        source_url="https://www.cdiscount.com/f-1-sku10_alt.html",
        collected_at=utc_now_iso(),
    )
    assert index.find_match(by_mref).matched_product_id == 10
    assert index.find_match(by_mref).matched_by == "manufacturer_reference"

    # Conflict when source_id points to 10 and canonical_url points to 20
    conflict = ProductRecord(
        source_id="sku10",
        canonical_url="https://www.cdiscount.com/f-1-sku20.html",
        source_url="https://www.cdiscount.com/f-1-sku20.html",
        collected_at=utc_now_iso(),
    )
    res = index.find_match(conflict)
    assert res.matched_product_id is None
    assert res.conflict_reason is not None
