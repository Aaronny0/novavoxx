"""Application settings loaded from environment variables and defaults."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env")


def _parse_bool(value: str | None, default: bool) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    """Immutable runtime configuration for the Cdiscount scraper."""

    base_url: str = os.getenv("CDISCOUNT_BASE_URL", "https://www.cdiscount.com/")
    allowed_image_hosts: tuple[str, ...] = ("www.cdiscount.com", "cdiscount.com")
    headless: bool = _parse_bool(os.getenv("HEADLESS"), default=False)
    request_delay_seconds: float = float(os.getenv("REQUEST_DELAY_SECONDS", "2.5"))
    max_consecutive_errors: int = int(os.getenv("MAX_CONSECUTIVE_ERRORS", "5"))
    navigation_timeout_ms: int = int(os.getenv("NAVIGATION_TIMEOUT_MS", "30000"))
    image_timeout_seconds: float = float(os.getenv("IMAGE_TIMEOUT_SECONDS", "20"))
    default_product_limit: int = int(os.getenv("DEFAULT_PRODUCT_LIMIT", "5"))
    user_locale: str = os.getenv("USER_LOCALE", "fr-FR")
    log_level: str = os.getenv("LOG_LEVEL", "INFO")

    project_root: Path = PROJECT_ROOT
    data_dir: Path = PROJECT_ROOT / os.getenv("DATA_DIR", "data")
    images_dir: Path = PROJECT_ROOT / os.getenv("IMAGES_DIR", "images/products")

    @property
    def database_path(self) -> Path:
        return self.data_dir / "database" / "cdiscount.db"

    @property
    def exports_dir(self) -> Path:
        return self.data_dir / "exports"

    @property
    def logs_dir(self) -> Path:
        return self.data_dir / "logs"

    def ensure_directories(self) -> None:
        """Create required runtime directories if they do not exist."""
        for directory in (
            self.data_dir,
            self.database_path.parent,
            self.exports_dir,
            self.logs_dir,
            self.images_dir,
        ):
            directory.mkdir(parents=True, exist_ok=True)


def get_settings() -> Settings:
    """Return configured Settings instance and ensure directories exist."""
    settings = Settings()
    settings.ensure_directories()
    return settings
