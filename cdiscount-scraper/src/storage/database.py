"""SQLite database connection and schema initialization."""

from __future__ import annotations

import sqlite3
from pathlib import Path

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id TEXT UNIQUE,
    commercial_reference TEXT,
    manufacturer_reference TEXT,
    gtin TEXT,
    name TEXT,
    brand TEXT,
    manufacturer TEXT,
    category TEXT,
    subcategory TEXT,
    categories_path_json TEXT,
    availability TEXT,
    price TEXT,
    price_currency TEXT,
    short_description TEXT,
    long_description TEXT,
    summary TEXT,
    highlights_json TEXT,
    source_url TEXT NOT NULL,
    canonical_url TEXT UNIQUE,
    first_seen_at TEXT NOT NULL,
    last_seen_at TEXT NOT NULL,
    data_status TEXT NOT NULL,
    image_download_status TEXT NOT NULL DEFAULT 'pending',
    errors_json TEXT,
    schema_version TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS product_specifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    section_name TEXT,
    specification_name TEXT NOT NULL,
    specification_value TEXT NOT NULL,
    specification_unit TEXT,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS product_images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    original_url TEXT NOT NULL,
    local_path TEXT,
    image_hash TEXT,
    image_format TEXT,
    width INTEGER,
    height INTEGER,
    is_primary INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL,
    download_status TEXT NOT NULL DEFAULT 'pending',
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
    UNIQUE(product_id, original_url)
);

CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    url TEXT NOT NULL UNIQUE,
    parent_id INTEGER,
    crawl_status TEXT NOT NULL DEFAULT 'pending',
    last_page_crawled INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT,
    FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS crawl_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url TEXT NOT NULL,
    crawl_type TEXT NOT NULL,
    status TEXT NOT NULL,
    collected_at TEXT NOT NULL,
    error_message TEXT
);

CREATE TABLE IF NOT EXISTS deduplication_conflicts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id TEXT,
    canonical_url TEXT,
    reason TEXT NOT NULL,
    detected_at TEXT NOT NULL
);
"""


def get_connection(db_path: Path) -> sqlite3.Connection:
    """Open SQLite connection with row_factory and foreign keys enabled."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_database(db_path: Path) -> None:
    """Create database tables if they do not already exist."""
    with get_connection(db_path) as conn:
        conn.executescript(SCHEMA_SQL)
        conn.commit()
