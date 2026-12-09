"""Safe page navigation, cookie banner dismissal, and access-block detection."""

from __future__ import annotations

import logging
import time

from playwright.sync_api import Page, Response, TimeoutError as PlaywrightTimeoutError

from src.utils.urls import is_allowed_cdiscount_url

logger = logging.getLogger("cdiscount_scraper.navigation")


class AccessBlockedError(RuntimeError):
    """Raised when the site returns an HTTP block, CAPTCHA, or anti-bot gate."""


def dismiss_cookie_banner(page: Page) -> None:
    """Close TrustCommander cookie consent banner if visible."""
    btn = page.locator("#footer_tc_privacy_button_3")
    try:
        if btn.is_visible(timeout=2000):
            btn.click(timeout=2500)
            page.wait_for_timeout(350)
    except PlaywrightTimeoutError:
        pass


def detect_access_block(page: Page, status_code: int | None) -> str | None:
    """Detect HTTP 403/429/5xx or CAPTCHA/anti-bot pages without bypassing them."""
    if status_code is not None and status_code in {401, 403, 429, 503}:
        return f"HTTP {status_code} reçu pour {page.url}"

    title = (page.title() or "").lower()
    body_snippet = ""
    try:
        body_snippet = (page.locator("body").inner_text(timeout=2000) or "")[:1500].lower()
    except Exception:
        pass

    markers = (
        "captcha",
        "verify you are human",
        "êtes-vous humain",
        "access denied",
        "datadome",
        "cloudflare",
    )
    for marker in markers:
        if marker in title or marker in body_snippet:
            return f"Protection détectée ({marker}) sur {page.url}"
    return None


def navigate_safely(
    page: Page,
    url: str,
    *,
    timeout_ms: int = 30000,
    delay_seconds: float = 0.0,
    allowed_hosts: tuple[str, ...] = ("www.cdiscount.com", "cdiscount.com"),
) -> Response | None:
    """Navigate to an allowed URL with polite delay and access-block detection."""
    if not is_allowed_cdiscount_url(url, allowed_hosts=allowed_hosts):
        raise ValueError(f"URL hors périmètre autorisé : {url}")

    if delay_seconds > 0:
        time.sleep(delay_seconds)

    response = page.goto(url, wait_until="domcontentloaded", timeout=timeout_ms)
    dismiss_cookie_banner(page)

    status = response.status if response else None
    block_reason = detect_access_block(page, status)
    if block_reason:
        logger.error("Arrêt navigation : %s", block_reason)
        raise AccessBlockedError(block_reason)

    return response
