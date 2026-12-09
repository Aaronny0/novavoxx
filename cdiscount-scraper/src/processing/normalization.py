"""Data normalization helpers for text, brands, categories, and specifications."""

from __future__ import annotations

import re

from src.processing.validation import ProductRecord


def clean_text(value: str | None) -> str | None:
    """Collapse excessive whitespace while preserving meaningful newlines."""
    if value is None:
        return None
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in value.splitlines()]
    cleaned = "\n".join(line for line in lines if line)
    return cleaned or None


def split_category_hierarchy(categories_path: list[str]) -> tuple[str | None, str | None]:
    """Derive top category and subcategory from breadcrumb path (excluding 'Accueil' and product title)."""
    filtered = [c for c in categories_path if c.lower() != "accueil"]
    if len(filtered) >= 3:
        return filtered[0], filtered[1]
    if len(filtered) == 2:
        return filtered[0], None
    if len(filtered) == 1:
        return filtered[0], None
    return None, None


def normalize_product(product: ProductRecord) -> ProductRecord:
    """Normalize text fields and derive category/subcategory without inventing missing data."""
    category, subcategory = split_category_hierarchy(product.categories_path)
    return product.model_copy(
        update={
            "name": clean_text(product.name),
            "brand": clean_text(product.brand),
            "manufacturer": clean_text(product.manufacturer),
            "short_description": clean_text(product.short_description),
            "long_description": clean_text(product.long_description),
            "summary": clean_text(product.summary),
            "category": product.category or category,
            "subcategory": product.subcategory or subcategory,
        }
    )
