"""Extraction of structured technical specifications from hydrated tables."""

from __future__ import annotations

from bs4 import BeautifulSoup

from src.processing.validation import ProductSpecification


def extract_specifications(soup: BeautifulSoup) -> list[ProductSpecification]:
    """Extract specification rows from [data-e2e='product-description-block'] .PanelContent."""
    specs: list[ProductSpecification] = []
    panel = soup.select_one('[data-e2e="product-description-block"] .PanelContent')
    if not panel:
        return specs

    for table in panel.find_all("table"):
        section_title: str | None = None
        prev = table.find_previous_sibling()
        if prev is not None:
            txt = prev.get_text(" ", strip=True)
            if txt and len(txt) < 100:
                section_title = txt

        for row in table.find_all("tr"):
            th = row.find("th")
            td = row.find("td")
            if not th or not td:
                continue
            name = th.get_text(" ", strip=True)
            value = td.get_text(" ", strip=True)
            if name and value:
                specs.append(
                    ProductSpecification(
                        section=section_title,
                        name=name,
                        value=value,
                        unit=None,
                    )
                )
    return specs
