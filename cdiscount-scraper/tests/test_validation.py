"""Tests for product validation and image byte verification."""

from __future__ import annotations

import io

import pytest
from PIL import Image

from src.processing.validation import ProductImage, ProductRecord, ProductSpecification, validate_product
from src.storage.image_storage import verify_image_bytes
from src.utils.helpers import utc_now_iso


def test_validate_product_states() -> None:
    now = utc_now_iso()
    invalid = validate_product(
        ProductRecord(source_url="https://www.cdiscount.com/x.html", collected_at=now)
    )
    assert invalid.validation_status == "invalid"

    partial = validate_product(
        ProductRecord(
            source_id="sku1",
            name="Produit Partiel",
            source_url="https://www.cdiscount.com/f-1-sku1.html",
            collected_at=now,
        )
    )
    assert partial.validation_status == "partial"

    valid = validate_product(
        ProductRecord(
            source_id="sku1",
            name="Produit Complet",
            source_url="https://www.cdiscount.com/f-1-sku1.html",
            specifications=[ProductSpecification(name="Marque", value="HP")],
            images=[ProductImage(original_url="https://www.cdiscount.com/pdt2/img.jpg")],
            collected_at=now,
        )
    )
    assert valid.validation_status == "valid"


def test_verify_image_bytes_valid_jpeg_and_rejects_html_or_empty() -> None:
    buf = io.BytesIO()
    Image.new("RGB", (120, 80), color=(10, 20, 30)).save(buf, format="JPEG")
    fmt, width, height = verify_image_bytes(buf.getvalue())
    assert fmt == "JPEG"
    assert (width, height) == (120, 80)

    with pytest.raises(ValueError):
        verify_image_bytes(b"")

    with pytest.raises(Exception):
        verify_image_bytes(b"<html><body>404 Not Found</body></html>")
