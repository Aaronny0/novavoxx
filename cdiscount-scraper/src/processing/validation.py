"""Pydantic product data models and structural validation."""

from __future__ import annotations

from pydantic import BaseModel, Field

SCHEMA_VERSION = "1.0.0"


class ProductSpecification(BaseModel):
    """Single technical specification entry."""

    section: str | None = None
    name: str
    value: str
    unit: str | None = None


class ProductImage(BaseModel):
    """Product image metadata and local verification details."""

    original_url: str
    local_path: str | None = None
    is_primary: bool = False
    position: int = 1
    image_format: str | None = None
    width: int | None = None
    height: int | None = None
    sha256: str | None = None
    download_status: str = "pending"


class ProductRecord(BaseModel):
    """Complete structured Cdiscount product model."""

    # Identification
    internal_id: int | None = None
    source_id: str | None = None
    commercial_reference: str | None = None
    manufacturer_reference: str | None = None
    gtin: str | None = None
    source_url: str
    canonical_url: str | None = None
    first_seen_at: str | None = None
    last_seen_at: str | None = None

    # Commercial information
    name: str | None = None
    brand: str | None = None
    manufacturer: str | None = None
    category: str | None = None
    subcategory: str | None = None
    categories_path: list[str] = Field(default_factory=list)
    availability: str | None = None
    price: str | None = None
    price_currency: str | None = None

    # Descriptions
    short_description: str | None = None
    long_description: str | None = None
    summary: str | None = None
    highlights: list[str] = Field(default_factory=list)

    # Specifications & Images
    specifications: list[ProductSpecification] = Field(default_factory=list)
    images: list[ProductImage] = Field(default_factory=list)

    # Metadata
    source: str = "cdiscount"
    collected_at: str
    validation_status: str = "valid"
    image_download_status: str = "pending"
    errors: list[str] = Field(default_factory=list)
    schema_version: str = SCHEMA_VERSION


def validate_product(product: ProductRecord) -> ProductRecord:
    """Validate completeness of extracted product and set validation_status."""
    issues: list[str] = list(product.errors)
    if not product.name:
        issues.append("Nom du produit manquant")
    if not product.source_id and not product.canonical_url:
        issues.append("Identifiant source et URL canonique manquants")

    if not product.name or (not product.source_id and not product.canonical_url):
        status = "invalid"
    elif issues or not product.specifications or not product.images:
        status = "partial"
    else:
        status = "valid"

    return product.model_copy(update={"validation_status": status, "errors": issues})
