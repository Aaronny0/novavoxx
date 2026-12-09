"""Tests for SQLite repository, resume behavior, exports, and reporting."""

from __future__ import annotations

import json
from pathlib import Path

from src.monitoring.reports import export_catalog_csv, export_catalog_json, generate_report
from src.processing.validation import ProductImage, ProductRecord, ProductSpecification
from src.storage.product_repository import ProductRepository
from src.utils.helpers import utc_now_iso


def test_repository_upsert_resume_and_exports(tmp_path: Path) -> None:
    db_path = tmp_path / "test.db"
    repo = ProductRepository(db_path)

    p1 = ProductRecord(
        source_id="sku1",
        name="Laptop A",
        brand="HP",
        category="Informatique",
        subcategory="Ordinateur Portable",
        source_url="https://www.cdiscount.com/f-10709-sku1.html",
        canonical_url="https://www.cdiscount.com/f-10709-sku1.html",
        specifications=[ProductSpecification(section="Général", name="RAM", value="16 Go")],
        images=[ProductImage(original_url="https://www.cdiscount.com/pdt2/a.jpg", is_primary=True, position=1)],
        collected_at=utc_now_iso(),
    )
    pid1 = repo.upsert_product(p1)
    assert repo.has_product_url_or_id("sku1", p1.source_url) is True

    # Upsert again updates without creating duplicate row
    p1_updated = p1.model_copy(update={"price": "599.00"})
    pid1_again = repo.upsert_product(p1_updated)
    assert pid1_again == pid1
    assert repo.get_stats()["total_products"] == 1

    # Exports
    json_out = tmp_path / "out.json"
    csv_out = tmp_path / "out.csv"
    report_out = tmp_path / "report.md"

    assert export_catalog_json(repo, json_out, category_filter="Informatique") == 1
    data = json.loads(json_out.read_text(encoding="utf-8"))
    assert data[0]["price"] == "599.00"
    assert data[0]["specifications"][0]["name"] == "RAM"

    assert export_catalog_csv(repo, csv_out) == 1
    assert "Laptop A" in csv_out.read_text(encoding="utf-8-sig")

    stats = generate_report(repo, report_out)
    assert stats["total_products"] == 1
    assert report_out.exists()
