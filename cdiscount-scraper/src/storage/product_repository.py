"""SQLite repository for products, specifications, images, categories, and crawl history."""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Any

from src.processing.deduplication import DeduplicationIndex
from src.processing.validation import ProductImage, ProductRecord, ProductSpecification
from src.storage.database import get_connection, init_database
from src.utils.helpers import utc_now_iso


class ProductRepository:
    """Persistence operations backed by SQLite."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        init_database(self.db_path)

    def _connect(self) -> sqlite3.Connection:
        return get_connection(self.db_path)

    def build_dedup_index(self) -> DeduplicationIndex:
        """Load existing product identifiers into an in-memory DeduplicationIndex."""
        index = DeduplicationIndex()
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT id, source_id, canonical_url, brand, manufacturer_reference FROM products"
            ).fetchall()
            for row in rows:
                index.register(
                    row["id"],
                    source_id=row["source_id"],
                    canonical_url=row["canonical_url"],
                    brand=row["brand"],
                    manufacturer_reference=row["manufacturer_reference"],
                )
        return index

    def has_product_url_or_id(self, source_id: str | None, url: str) -> bool:
        """Return True if product already exists by source_id or canonical/source URL."""
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT 1 FROM products
                WHERE (source_id IS NOT NULL AND LOWER(source_id) = LOWER(?))
                   OR LOWER(canonical_url) = LOWER(?)
                   OR LOWER(source_url) = LOWER(?)
                LIMIT 1
                """,
                (source_id, url, url),
            ).fetchone()
            return row is not None

    def upsert_product(self, product: ProductRecord) -> int:
        """Insert or update a product with its specifications and images."""
        index = self.build_dedup_index()
        match = index.find_match(product)
        now = utc_now_iso()

        with self._connect() as conn:
            if match.conflict_reason:
                conn.execute(
                    """
                    INSERT INTO deduplication_conflicts (source_id, canonical_url, reason, detected_at)
                    VALUES (?, ?, ?, ?)
                    """,
                    (product.source_id, product.canonical_url, match.conflict_reason, now),
                )
                conn.commit()
                raise ValueError(match.conflict_reason)

            if match.matched_product_id is not None:
                product_id = match.matched_product_id
                conn.execute(
                    """
                    UPDATE products SET
                        source_id = COALESCE(?, source_id),
                        commercial_reference = COALESCE(?, commercial_reference),
                        manufacturer_reference = COALESCE(?, manufacturer_reference),
                        gtin = COALESCE(?, gtin),
                        name = COALESCE(?, name),
                        brand = COALESCE(?, brand),
                        manufacturer = COALESCE(?, manufacturer),
                        category = COALESCE(?, category),
                        subcategory = COALESCE(?, subcategory),
                        categories_path_json = ?,
                        availability = ?,
                        price = ?,
                        price_currency = ?,
                        short_description = ?,
                        long_description = ?,
                        summary = ?,
                        highlights_json = ?,
                        source_url = ?,
                        canonical_url = COALESCE(?, canonical_url),
                        last_seen_at = ?,
                        data_status = ?,
                        image_download_status = ?,
                        errors_json = ?,
                        schema_version = ?
                    WHERE id = ?
                    """,
                    (
                        product.source_id,
                        product.commercial_reference,
                        product.manufacturer_reference,
                        product.gtin,
                        product.name,
                        product.brand,
                        product.manufacturer,
                        product.category,
                        product.subcategory,
                        json.dumps(product.categories_path, ensure_ascii=False),
                        product.availability,
                        product.price,
                        product.price_currency,
                        product.short_description,
                        product.long_description,
                        product.summary,
                        json.dumps(product.highlights, ensure_ascii=False),
                        product.source_url,
                        product.canonical_url,
                        now,
                        product.validation_status,
                        product.image_download_status,
                        json.dumps(product.errors, ensure_ascii=False),
                        product.schema_version,
                        product_id,
                    ),
                )
                conn.execute("DELETE FROM product_specifications WHERE product_id = ?", (product_id,))
            else:
                cur = conn.execute(
                    """
                    INSERT INTO products (
                        source_id, commercial_reference, manufacturer_reference, gtin,
                        name, brand, manufacturer, category, subcategory, categories_path_json,
                        availability, price, price_currency, short_description, long_description,
                        summary, highlights_json, source_url, canonical_url,
                        first_seen_at, last_seen_at, data_status, image_download_status,
                        errors_json, schema_version
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        product.source_id,
                        product.commercial_reference,
                        product.manufacturer_reference,
                        product.gtin,
                        product.name,
                        product.brand,
                        product.manufacturer,
                        product.category,
                        product.subcategory,
                        json.dumps(product.categories_path, ensure_ascii=False),
                        product.availability,
                        product.price,
                        product.price_currency,
                        product.short_description,
                        product.long_description,
                        product.summary,
                        json.dumps(product.highlights, ensure_ascii=False),
                        product.source_url,
                        product.canonical_url,
                        product.first_seen_at or now,
                        now,
                        product.validation_status,
                        product.image_download_status,
                        json.dumps(product.errors, ensure_ascii=False),
                        product.schema_version,
                    ),
                )
                assert cur.lastrowid is not None
                product_id = int(cur.lastrowid)

            for spec in product.specifications:
                conn.execute(
                    """
                    INSERT INTO product_specifications (
                        product_id, section_name, specification_name, specification_value, specification_unit
                    ) VALUES (?, ?, ?, ?, ?)
                    """,
                    (product_id, spec.section, spec.name, spec.value, spec.unit),
                )

            for img in product.images:
                conn.execute(
                    """
                    INSERT INTO product_images (
                        product_id, original_url, local_path, image_hash, image_format,
                        width, height, is_primary, position, download_status
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(product_id, original_url) DO UPDATE SET
                        local_path = COALESCE(excluded.local_path, product_images.local_path),
                        image_hash = COALESCE(excluded.image_hash, product_images.image_hash),
                        image_format = COALESCE(excluded.image_format, product_images.image_format),
                        width = COALESCE(excluded.width, product_images.width),
                        height = COALESCE(excluded.height, product_images.height),
                        is_primary = excluded.is_primary,
                        position = excluded.position,
                        download_status = CASE
                            WHEN excluded.download_status = 'downloaded' THEN 'downloaded'
                            ELSE product_images.download_status
                        END
                    """,
                    (
                        product_id,
                        img.original_url,
                        img.local_path,
                        img.sha256,
                        img.image_format,
                        img.width,
                        img.height,
                        1 if img.is_primary else 0,
                        img.position,
                        img.download_status,
                    ),
                )

            conn.commit()
            return product_id

    def upsert_category(
        self,
        name: str,
        url: str,
        *,
        crawl_status: str = "pending",
        last_page_crawled: int = 0,
    ) -> None:
        """Register or update category crawl progress."""
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO categories (name, url, crawl_status, last_page_crawled, updated_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(url) DO UPDATE SET
                    name = excluded.name,
                    crawl_status = excluded.crawl_status,
                    last_page_crawled = excluded.last_page_crawled,
                    updated_at = excluded.updated_at
                """,
                (name, url, crawl_status, last_page_crawled, utc_now_iso()),
            )
            conn.commit()

    def record_crawl_history(
        self,
        url: str,
        crawl_type: str,
        status: str,
        error_message: str | None = None,
    ) -> None:
        """Append an entry to crawl_history."""
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO crawl_history (url, crawl_type, status, collected_at, error_message)
                VALUES (?, ?, ?, ?, ?)
                """,
                (url, crawl_type, status, utc_now_iso(), error_message),
            )
            conn.commit()

    def fetch_products(self, category_filter: str | None = None) -> list[ProductRecord]:
        """Load products (with specs and images) from SQLite, optionally filtered by category."""
        with self._connect() as conn:
            if category_filter:
                rows = conn.execute(
                    """
                    SELECT * FROM products
                    WHERE LOWER(category) = LOWER(?) OR LOWER(subcategory) = LOWER(?)
                    ORDER BY id ASC
                    """,
                    (category_filter, category_filter),
                ).fetchall()
            else:
                rows = conn.execute("SELECT * FROM products ORDER BY id ASC").fetchall()

            products: list[ProductRecord] = []
            for row in rows:
                pid = row["id"]
                spec_rows = conn.execute(
                    "SELECT * FROM product_specifications WHERE product_id = ? ORDER BY id ASC",
                    (pid,),
                ).fetchall()
                img_rows = conn.execute(
                    "SELECT * FROM product_images WHERE product_id = ? ORDER BY position ASC",
                    (pid,),
                ).fetchall()

                specs = [
                    ProductSpecification(
                        section=s["section_name"],
                        name=s["specification_name"],
                        value=s["specification_value"],
                        unit=s["specification_unit"],
                    )
                    for s in spec_rows
                ]
                imgs = [
                    ProductImage(
                        original_url=im["original_url"],
                        local_path=im["local_path"],
                        sha256=im["image_hash"],
                        image_format=im["image_format"],
                        width=im["width"],
                        height=im["height"],
                        is_primary=bool(im["is_primary"]),
                        position=im["position"],
                        download_status=im["download_status"],
                    )
                    for im in img_rows
                ]
                products.append(
                    ProductRecord(
                        internal_id=pid,
                        source_id=row["source_id"],
                        commercial_reference=row["commercial_reference"],
                        manufacturer_reference=row["manufacturer_reference"],
                        gtin=row["gtin"],
                        name=row["name"],
                        brand=row["brand"],
                        manufacturer=row["manufacturer"],
                        category=row["category"],
                        subcategory=row["subcategory"],
                        categories_path=json.loads(row["categories_path_json"] or "[]"),
                        availability=row["availability"],
                        price=row["price"],
                        price_currency=row["price_currency"],
                        short_description=row["short_description"],
                        long_description=row["long_description"],
                        summary=row["summary"],
                        highlights=json.loads(row["highlights_json"] or "[]"),
                        specifications=specs,
                        images=imgs,
                        source_url=row["source_url"],
                        canonical_url=row["canonical_url"],
                        first_seen_at=row["first_seen_at"],
                        last_seen_at=row["last_seen_at"],
                        collected_at=row["last_seen_at"],
                        validation_status=row["data_status"],
                        image_download_status=row["image_download_status"],
                        errors=json.loads(row["errors_json"] or "[]"),
                        schema_version=row["schema_version"],
                    )
                )
            return products

    def get_stats(self) -> dict[str, Any]:
        """Return summary statistics from SQLite."""
        with self._connect() as conn:
            total_products = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
            valid_products = conn.execute(
                "SELECT COUNT(*) FROM products WHERE data_status = 'valid'"
            ).fetchone()[0]
            partial_products = conn.execute(
                "SELECT COUNT(*) FROM products WHERE data_status = 'partial'"
            ).fetchone()[0]
            total_specs = conn.execute("SELECT COUNT(*) FROM product_specifications").fetchone()[0]
            total_images = conn.execute("SELECT COUNT(*) FROM product_images").fetchone()[0]
            downloaded_images = conn.execute(
                "SELECT COUNT(*) FROM product_images WHERE download_status = 'downloaded'"
            ).fetchone()[0]
            failed_images = conn.execute(
                "SELECT COUNT(*) FROM product_images WHERE download_status = 'failed'"
            ).fetchone()[0]
            categories_count = conn.execute("SELECT COUNT(*) FROM categories").fetchone()[0]
            conflicts_count = conn.execute(
                "SELECT COUNT(*) FROM deduplication_conflicts"
            ).fetchone()[0]
            crawl_errors = conn.execute(
                "SELECT COUNT(*) FROM crawl_history WHERE status = 'error'"
            ).fetchone()[0]

            return {
                "total_products": total_products,
                "valid_products": valid_products,
                "partial_products": partial_products,
                "total_specifications": total_specs,
                "total_images": total_images,
                "downloaded_images": downloaded_images,
                "failed_images": failed_images,
                "categories_count": categories_count,
                "deduplication_conflicts": conflicts_count,
                "crawl_errors": crawl_errors,
            }
