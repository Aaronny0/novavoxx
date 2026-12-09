"""Image download, Pillow verification, SHA-256 hashing, and local organization."""

from __future__ import annotations

import hashlib
import io
import logging
from pathlib import Path

import httpx
from PIL import Image, UnidentifiedImageError

from src.processing.validation import ProductImage, ProductRecord
from src.utils.helpers import safe_slug
from src.utils.urls import is_allowed_cdiscount_url

logger = logging.getLogger("cdiscount_scraper.images")

FORMAT_EXTENSIONS = {
    "JPEG": ".jpg",
    "PNG": ".png",
    "WEBP": ".webp",
    "GIF": ".gif",
}


def verify_image_bytes(data: bytes) -> tuple[str, int, int]:
    """Verify bytes are a real non-empty image and return (format, width, height)."""
    if not data:
        raise ValueError("Fichier image vide")

    with Image.open(io.BytesIO(data)) as img:
        img.verify()

    with Image.open(io.BytesIO(data)) as img:
        fmt = (img.format or "").upper()
        width, height = img.size

    if fmt not in FORMAT_EXTENSIONS or width <= 0 or height <= 0:
        raise ValueError(f"Format ou dimensions d'image invalides : {fmt} ({width}x{height})")

    return fmt, width, height


def download_product_images(
    product: ProductRecord,
    images_root: Path,
    *,
    timeout_seconds: float = 20.0,
    allowed_hosts: tuple[str, ...] = ("www.cdiscount.com", "cdiscount.com"),
) -> ProductRecord:
    """Download, verify, hash, and store images for a single product."""
    if not product.images:
        return product.model_copy(update={"image_download_status": "none"})

    product_folder_name = safe_slug(product.source_id or str(product.internal_id or "product"))
    product_dir = images_root / product_folder_name
    product_dir.mkdir(parents=True, exist_ok=True)

    updated_images: list[ProductImage] = []
    seen_hashes: set[str] = set()
    downloaded_count = 0
    failed_count = 0

    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        ),
        "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        "Referer": product.source_url,
    }

    with httpx.Client(timeout=timeout_seconds, follow_redirects=True, headers=headers) as client:
        for idx, img in enumerate(product.images):
            if not is_allowed_cdiscount_url(img.original_url, allowed_hosts=allowed_hosts):
                logger.warning("Domaine image non autorisé ignoré : %s", img.original_url)
                updated_images.append(img.model_copy(update={"download_status": "rejected_domain"}))
                failed_count += 1
                continue

            try:
                resp = client.get(img.original_url)
                if resp.status_code != 200:
                    raise ValueError(f"HTTP {resp.status_code}")

                content_type = resp.headers.get("content-type", "").lower()
                if content_type and not content_type.startswith("image/"):
                    raise ValueError(f"Content-Type non image : {content_type}")

                fmt, width, height = verify_image_bytes(resp.content)
                sha256 = hashlib.sha256(resp.content).hexdigest()

                if sha256 in seen_hashes:
                    updated_images.append(
                        img.model_copy(
                            update={
                                "sha256": sha256,
                                "image_format": fmt,
                                "width": width,
                                "height": height,
                                "download_status": "duplicate_skipped",
                            }
                        )
                    )
                    continue
                seen_hashes.add(sha256)

                ext = FORMAT_EXTENSIONS[fmt]
                filename = f"main{ext}" if img.is_primary else f"image_{idx:03d}{ext}"
                target_path = product_dir / filename

                if not target_path.exists() or hashlib.sha256(target_path.read_bytes()).hexdigest() != sha256:
                    target_path.write_bytes(resp.content)

                downloaded_count += 1
                updated_images.append(
                    img.model_copy(
                        update={
                            "local_path": str(target_path),
                            "sha256": sha256,
                            "image_format": fmt,
                            "width": width,
                            "height": height,
                            "download_status": "downloaded",
                        }
                    )
                )
            except (httpx.HTTPError, UnidentifiedImageError, ValueError, OSError) as exc:
                logger.warning("Échec téléchargement image %s : %s", img.original_url, exc)
                failed_count += 1
                updated_images.append(img.model_copy(update={"download_status": "failed"}))

    if downloaded_count > 0 and failed_count == 0:
        overall = "completed"
    elif downloaded_count > 0:
        overall = "partial"
    else:
        overall = "failed"

    return product.model_copy(update={"images": updated_images, "image_download_status": overall})
