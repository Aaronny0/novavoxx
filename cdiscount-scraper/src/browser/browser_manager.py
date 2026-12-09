"""Playwright browser lifecycle manager."""

from __future__ import annotations

from contextlib import contextmanager
from collections.abc import Iterator

from playwright.sync_api import Browser, BrowserContext, Page, Playwright, sync_playwright

from config.settings import Settings


class BrowserManager:
    """Manages a single controlled Playwright Chromium session."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._playwright: Playwright | None = None
        self._browser: Browser | None = None
        self._context: BrowserContext | None = None

    @contextmanager
    def session(self) -> Iterator[Page]:
        """Open a Chromium browser context and yield a Page, closing cleanly on exit."""
        self._playwright = sync_playwright().start()
        self._browser = self._playwright.chromium.launch(headless=self.settings.headless)
        self._context = self._browser.new_context(
            locale=self.settings.user_locale,
            viewport={"width": 1366, "height": 900},
        )
        page = self._context.new_page()
        try:
            yield page
        finally:
            if self._context:
                self._context.close()
            if self._browser:
                self._browser.close()
            if self._playwright:
                self._playwright.stop()
