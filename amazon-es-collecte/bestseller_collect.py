from __future__ import annotations

import argparse
import csv
import json
import os
import random
import re
import sys
import tempfile
import time
from collections import Counter
from datetime import date
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

from bs4 import BeautifulSoup
from playwright.sync_api import Page, sync_playwright

import collecte as existing

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
OUTPUT_CSV = HERE / "fiches.csv"
SHARED_CSV = ROOT / "amazon-es-collecte-antigravity" / "fiches.csv"
PROGRESS_FILE = ROOT / "progression.md"
REPORT_FILE = ROOT / "rapport.md"
HTML_DIR = HERE / "html"
IMAGE_DIR = HERE / "images"
POSTAL_CODE = "28001"
TARGET_COUNT = 100
PAGE_NUMBERS = (1, 2)
ERROR_PAUSE_SECONDS = 5
CAPTCHA_PAUSE_SECONDS = 60

CSV_FIELDS = [*existing.CSV_FIELDS, "source"]
CATEGORY_CONFIG = {
    "smartphones": {
        "primary": "https://www.amazon.es/gp/bestsellers/electronics/934197031",
        "primary_label": "Móviles libres",
        "fallbacks": [
            "https://www.amazon.es/gp/bestsellers/electronics/17425698031",
            "https://www.amazon.es/gp/bestsellers/electronics/17328039031",
        ],
        "fallback_labels": [
            "Móviles y smartphones, incluidos reacondicionados",
            "Renewed: Smartphones y Móviles",
        ],
        "new_releases": [
            "https://www.amazon.es/gp/new-releases/electronics/934197031",
            "https://www.amazon.es/gp/new-releases/electronics/17425698031",
            "https://www.amazon.es/gp/new-releases/electronics/17328039031",
        ],
        "new_release_labels": [
            "Novedades más populares — móviles libres",
            "Novedades más populares — móviles y smartphones",
            "Novedades más populares — móviles reacondicionados",
        ],
    },
    "laptops": {
        "primary": "https://www.amazon.es/gp/bestsellers/computers/938008031",
        "primary_label": "Portátiles",
        "fallbacks": [
            "https://www.amazon.es/gp/bestsellers/computers/30117744031",
            "https://www.amazon.es/gp/bestsellers/computers/30117745031",
        ],
        "fallback_labels": [
            "Portátiles tradicionales",
            "Portátiles 2 en 1",
        ],
        "new_releases": [
            "https://www.amazon.es/gp/new-releases/computers/938008031",
            "https://www.amazon.es/gp/new-releases/computers/30117744031",
            "https://www.amazon.es/gp/new-releases/computers/30117745031",
        ],
        "new_release_labels": [
            "Novedades más populares — portátiles",
            "Novedades más populares — portátiles tradicionales",
            "Novedades más populares — portátiles 2 en 1",
        ],
    },
    "peripherals": {
        "primary": "https://www.amazon.es/gp/bestsellers/computers/937887031",
        "primary_label": "Teclados, ratones y periféricos de entrada",
        "fallbacks": [
            "https://www.amazon.es/gp/bestsellers/computers/937892031",
            "https://www.amazon.es/gp/bestsellers/computers/937890031",
            "https://www.amazon.es/gp/bestsellers/computers/937891031",
            "https://www.amazon.es/gp/bestsellers/computers/937818031",
        ],
        "fallback_labels": [
            "Teclados",
            "Ratones",
            "Tabletas gráficas",
            "Accesorios para teclados y ratones",
        ],
        "new_releases": [
            "https://www.amazon.es/gp/new-releases/computers/937887031",
            "https://www.amazon.es/gp/new-releases/computers/937892031",
            "https://www.amazon.es/gp/new-releases/computers/937890031",
            "https://www.amazon.es/gp/new-releases/computers/937891031",
            "https://www.amazon.es/gp/new-releases/computers/937818031",
        ],
        "new_release_labels": [
            "Novedades más populares — teclados, ratones y periféricos de entrada",
            "Novedades más populares — teclados",
            "Novedades más populares — ratones",
            "Novedades más populares — tabletas gráficas",
            "Novedades más populares — accesorios para teclados y ratones",
        ],
    },
    "desktops": {
        "primary": "https://www.amazon.es/gp/bestsellers/computers/937994031",
        "primary_label": "Ordenadores de sobremesa",
        "fallbacks": [
            "https://www.amazon.es/gp/bestsellers/computers/13829965031",
            "https://www.amazon.es/gp/bestsellers/computers/13829964031",
            "https://www.amazon.es/gp/bestsellers/computers/56164442031",
        ],
        "fallback_labels": ["Torres", "Todo en uno", "PC Sticks"],
        "new_releases": [
            "https://www.amazon.es/gp/new-releases/computers/937994031",
            "https://www.amazon.es/gp/new-releases/computers/13829965031",
            "https://www.amazon.es/gp/new-releases/computers/13829964031",
            "https://www.amazon.es/gp/new-releases/computers/56164442031",
        ],
        "new_release_labels": [
            "Novedades más populares — ordenadores de sobremesa",
            "Novedades más populares — torres",
            "Novedades más populares — todo en uno",
            "Novedades más populares — PC Sticks",
        ],
    },
    "monitors": {
        "primary": "https://www.amazon.es/gp/bestsellers/computers/937992031",
        "primary_label": "Monitores",
        "new_releases": [
            "https://www.amazon.es/gp/new-releases/computers/937992031",
        ],
        "new_release_labels": [
            "Novedades más populares — monitores",
        ],
    },
    "tvs": {
        "primary": "https://www.amazon.es/gp/bestsellers/electronics/934359031",
        "primary_label": "Televisores",
        "fallbacks": [
            "https://www.amazon.es/gp/bestsellers/electronics/934167031",
        ],
        "fallback_labels": ["Televisores portátiles"],
        "new_releases": [
            "https://www.amazon.es/gp/new-releases/electronics/934359031",
            "https://www.amazon.es/gp/new-releases/electronics/934167031",
        ],
        "new_release_labels": [
            "Novedades más populares — televisores",
            "Novedades más populares — televisores portátiles",
        ],
    },
    "headphones": {
        "primary": "https://www.amazon.es/gp/bestsellers/electronics/665477031",
        "primary_label": "Auriculares Bluetooth y audio portátil",
        "fallbacks": [
            "https://www.amazon.es/gp/bestsellers/videogames/911106031",
            "https://www.amazon.es/gp/bestsellers/electronics/665476031",
        ],
        "fallback_labels": [
            "Auriculares gaming",
            "Auriculares de diadema y audio Hi-Fi",
        ],
        "new_releases": [
            "https://www.amazon.es/gp/new-releases/electronics/665477031",
            "https://www.amazon.es/gp/new-releases/electronics/665476031",
        ],
        "new_release_labels": [
            "Novedades más populares — audio portátil y auriculares",
            "Novedades más populares — Hi-Fi y auriculares",
        ],
    },
    "cooling": {
        "primary": "https://www.amazon.es/gp/bestsellers/appliances/14565216031",
        "primary_label": "Frigoríficos combi",
        "fallbacks": [
            "https://www.amazon.es/gp/bestsellers/appliances/14565170031",
            "https://www.amazon.es/gp/bestsellers/appliances/14565214031",
            "https://www.amazon.es/gp/bestsellers/appliances/14565215031",
        ],
        "fallback_labels": [
            "Frigoríficos y congeladores, incluidos frigoríficos americanos",
            "Congeladores",
            "Frigoríficos de 1 puerta y otros frigoríficos",
        ],
        "new_releases": [
            "https://www.amazon.es/gp/new-releases/appliances/14565216031",
            "https://www.amazon.es/gp/new-releases/appliances/14565170031",
            "https://www.amazon.es/gp/new-releases/appliances/14565214031",
            "https://www.amazon.es/gp/new-releases/appliances/14565215031",
        ],
        "new_release_labels": [
            "Novedades más populares — frigoríficos combi",
            "Novedades más populares — frigoríficos y congeladores",
            "Novedades más populares — congeladores",
            "Novedades más populares — frigoríficos",
        ],
    },
    "cooking": {
        "primary": "https://www.amazon.es/gp/bestsellers/appliances/14565171031",
        "fallbacks": [
            "https://www.amazon.es/gp/bestsellers/appliances/14565218031",
            "https://www.amazon.es/gp/bestsellers/appliances/14565217031",
            "https://www.amazon.es/gp/bestsellers/appliances/14565220031",
        ],
    },
    "laundry": {
        "primary": "https://www.amazon.es/gp/bestsellers/appliances/14565164031",
        "primary_label": "Lavadoras y secadoras",
        "fallbacks": [
            "https://www.amazon.es/gp/bestsellers/appliances/14565205031",
            "https://www.amazon.es/gp/bestsellers/appliances/14565202031",
            "https://www.amazon.es/gp/bestsellers/appliances/14565201031",
        ],
        "fallback_labels": [
            "Lavadoras",
            "Secadoras",
            "Lavadoras-secadoras",
        ],
    },
    "kitchen": {
        "primary": "https://www.amazon.es/gp/bestsellers/kitchen/2165553031",
        "primary_label": "Kitchen Tools & Gadgets",
        "fallbacks": [
            "https://www.amazon.es/gp/bestsellers/kitchen/92039396031",
            "https://www.amazon.es/gp/bestsellers/kitchen/2165211031",
        ],
        "fallback_labels": [
            "Kitchenware and pastries",
            "Kitchen Storage & Organisation",
        ],
        "new_releases": [
            "https://www.amazon.es/gp/new-releases/kitchen/2165553031",
            "https://www.amazon.es/gp/new-releases/kitchen/92039396031",
            "https://www.amazon.es/gp/new-releases/kitchen/2165211031",
        ],
        "new_release_labels": [
            "Novedades más populares — Kitchen Tools & Gadgets",
            "Novedades más populares — Kitchenware and pastries",
            "Novedades más populares — Kitchen Storage & Organisation",
        ],
    },
    "fitness": {
        "primary": "https://www.amazon.es/gp/bestsellers/sports/2928495031",
        "primary_label": "Exercise and fitness",
        "fallbacks": [
            "https://www.amazon.es/gp/bestsellers/sports/2928523031",
            "https://www.amazon.es/gp/bestsellers/sports/2928767031",
            "https://www.amazon.es/gp/bestsellers/sports/2928768031",
            "https://www.amazon.es/gp/bestsellers/sports/2928769031",
            "https://www.amazon.es/gp/bestsellers/sports/2928772031",
            "https://www.amazon.es/gp/bestsellers/sports/2928764031",
            "https://www.amazon.es/gp/bestsellers/sports/2928766031",
            "https://www.amazon.es/gp/bestsellers/sports/2928771031",
        ],
        "fallback_labels": [
            "Running",
            "Musculación",
            "Máquinas de cardio",
            "Pilates",
            "Yoga",
            "Accesorios de fitness",
            "Entrenadores de equilibrio",
            "Trampolines y accesorios",
        ],
        "new_releases": [
            "https://www.amazon.es/gp/new-releases/sports/2928495031",
            "https://www.amazon.es/gp/new-releases/sports/2928523031",
            "https://www.amazon.es/gp/new-releases/sports/2928767031",
            "https://www.amazon.es/gp/new-releases/sports/2928768031",
            "https://www.amazon.es/gp/new-releases/sports/2928769031",
            "https://www.amazon.es/gp/new-releases/sports/2928772031",
        ],
        "new_release_labels": [
            "Novedades más populares — Exercise and fitness",
            "Novedades más populares — Running",
            "Novedades más populares — Musculación",
            "Novedades más populares — Máquinas de cardio",
            "Novedades más populares — Pilates",
            "Novedades más populares — Yoga",
        ],
    },
    "beauty": {
        "primary": "https://www.amazon.es/gp/bestsellers/beauty",
        "primary_label": "Belleza",
        "fallbacks": [
            "https://www.amazon.es/gp/bestsellers/beauty/6397934031",
            "https://www.amazon.es/gp/bestsellers/beauty/6397823031",
            "https://www.amazon.es/gp/bestsellers/beauty/4347698031",
        ],
        "fallback_labels": ["Skin Care", "Make-up", "Hair Care"],
    },
}
PRIORITY_ORDER = [
    "smartphones",
    "laptops",
    "tvs",
    "headphones",
    "cooling",
    "cooking",
    "laundry",
    "kitchen",
    "fitness",
    "beauty",
]
SPANISH_MONTHS = {
    "enero": 1,
    "febrero": 2,
    "marzo": 3,
    "abril": 4,
    "mayo": 5,
    "junio": 6,
    "julio": 7,
    "agosto": 8,
    "septiembre": 9,
    "setiembre": 9,
    "octubre": 10,
    "noviembre": 11,
    "diciembre": 12,
}
REVIEW_SELECTORS = (
    "#reviewsMedley",
    "#reviews",
    "#cm_cr-review_list",
    "#customerReviews",
    "#customer-reviews_feature_div",
    "#detailBullets_averageCustomerReviews",
    "#averageCustomerReviews",
    "#averageCustomerReviews_feature_div",
    "#customerReviewsAttribute_feature_div",
    "#customerReviewsAttributeThirdColumnATF_feature_div",
    "#vse-customer-review-link",
    "#nav-assist-skip-to-reviews",
    "#acrPopover",
    "#acrCustomerReviewLink",
    "[data-hook='review']",
    "[data-hook='cr-widget-FocalReviews']",
    "[data-feature-name='customer-reviews']",
    "[data-cel-widget='customer-reviews_feature_div']",
    "#aplus_feature_div",
)
REVIEW_LABEL_PATTERN = re.compile(
    r"opiniones?\s+de(?:\s+los)?\s+clientes?|"
    r"valoraci[oó]n(?:\s+media)?(?:\s+de\s+los?\s+clientes?)?|"
    r"(?:customer\s+)?reviews?|(?:customer\s+)?ratings?",
    re.I,
)


class PageReadError(RuntimeError):
    pass


def safe_print(message: str) -> None:
    encoding = sys.stdout.encoding or "utf-8"
    sys.stdout.write(message.encode(encoding, errors="backslashreplace").decode(encoding) + "\n")
    sys.stdout.flush()


def retry_pause(error: Exception) -> int:
    return CAPTCHA_PAUSE_SECONDS if "captcha" in str(error).casefold() else ERROR_PAUSE_SECONDS


def read_asins(path: Path) -> set[str]:
    if not path.exists():
        return set()
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return {
            row.get("asin", "").strip().upper()
            for row in csv.DictReader(stream, delimiter=";")
            if row.get("asin", "").strip()
        }


def ensure_source_column() -> None:
    if not OUTPUT_CSV.exists() or OUTPUT_CSV.stat().st_size == 0:
        with OUTPUT_CSV.open("w", encoding="utf-8-sig", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=CSV_FIELDS, delimiter=";")
            writer.writeheader()
        return

    with OUTPUT_CSV.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream, delimiter=";")
        old_fields = reader.fieldnames or []
        if "source" in old_fields:
            return
        rows = list(reader)

    fd, temporary_name = tempfile.mkstemp(
        prefix="fiches-",
        suffix=".csv.tmp",
        dir=OUTPUT_CSV.parent,
    )
    try:
        with os.fdopen(fd, "w", encoding="utf-8-sig", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=CSV_FIELDS, delimiter=";")
            writer.writeheader()
            writer.writerows(
                {field: row.get(field, "") for field in CSV_FIELDS}
                for row in rows
            )
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary_name, OUTPUT_CSV)
    finally:
        if os.path.exists(temporary_name):
            os.unlink(temporary_name)


def category_rows(category: str) -> list[dict[str, str]]:
    if not OUTPUT_CSV.exists():
        return []
    with OUTPUT_CSV.open(encoding="utf-8-sig", newline="") as stream:
        return [
            row
            for row in csv.DictReader(stream, delimiter=";")
            if row.get("categorie") == category
            and row.get("source", "").startswith("bestseller_rang_")
        ]


def append_record(record: dict[str, str]) -> None:
    with OUTPUT_CSV.open("a", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=CSV_FIELDS, delimiter=";")
        writer.writerow({field: record.get(field, "") for field in CSV_FIELDS})
        stream.flush()
        os.fsync(stream.fileno())


def empty_record(category: str, asin: str, rank: int, source_url: str) -> dict[str, str]:
    record = existing.empty_record(
        {
            "asin": asin,
            "categorie": category,
            "rang": str(rank),
            "url": f"https://www.amazon.es/dp/{asin}",
        }
    )
    record["source"] = f"bestseller_rang_{rank}"
    record["note"] = ""
    record["nb_avis"] = ""
    record["repartition_etoiles"] = ""
    return record


def confirm_delivery_destination(page: Page) -> None:
    for attempt in range(2):
        page.wait_for_timeout(6000 if attempt == 0 else ERROR_PAUSE_SECONDS * 1000)
        try:
            existing.dismiss_cookie_banner(page)
            existing.set_delivery_postal_code(page, POSTAL_CODE)
            delivery = page.locator("#nav-global-location-popover-link").inner_text()
            if POSTAL_CODE not in delivery:
                raise PageReadError(
                    f"Amazon.es n’a pas confirmé le code postal {POSTAL_CODE}."
                )
            return
        except Exception as error:
            if attempt == 1:
                raise PageReadError(
                    f"Impossible de confirmer la livraison à {POSTAL_CODE}: {error}"
                ) from error
            safe_print(
                f"Confirmation de livraison échouée; pause avant un nouvel essai: {error}"
            )


def list_candidates(page: Page, url: str, page_number: int) -> list[dict[str, Any]]:
    page_url = url if page_number == 1 else f"{url}?pg=2"
    last_error = "La page du classement n’a pas renvoyé de produits."

    for attempt in range(2):
        try:
            response = page.goto(
                page_url,
                wait_until="domcontentloaded",
                timeout=45000,
            )
            existing.dismiss_cookie_banner(page)
            page.wait_for_timeout(1200)
            existing.dismiss_cookie_banner(page)
            if existing.is_captcha(page):
                raise PageReadError("CAPTCHA détecté sur la page du classement.")
            if response and response.status >= 400:
                raise PageReadError(f"HTTP {response.status} sur le classement.")

            page.locator("#gridItemRoot").first.wait_for(
                state="attached",
                timeout=12000,
            )
            cards = page.locator("#gridItemRoot").evaluate_all(
                """elements => elements.map(element => ({
                    text: element.innerText || '',
                    links: Array.from(element.querySelectorAll('a[href*="/dp/"]'))
                        .map(link => link.href),
                    image: element.querySelector('img')?.src || ''
                }))"""
            )
            candidates: list[dict[str, Any]] = []
            seen: set[str] = set()
            for card in cards:
                rank_match = re.search(r"^\s*#\s*(\d+)\b", card["text"])
                asin_match = next(
                    (
                        re.search(r"/dp/([A-Z0-9]{10})(?:[/?]|$)", link, re.I)
                        for link in card["links"]
                        if re.search(r"/dp/[A-Z0-9]{10}(?:[/?]|$)", link, re.I)
                    ),
                    None,
                )
                if not rank_match or not asin_match:
                    continue
                asin = asin_match.group(1).upper()
                if asin in seen:
                    continue
                seen.add(asin)
                candidates.append(
                    {
                        "asin": asin,
                        "rank": int(rank_match.group(1)),
                        "title": card["text"].splitlines()[1].strip()
                        if len(card["text"].splitlines()) > 1
                        else "",
                        "url": f"https://www.amazon.es/dp/{asin}",
                    }
                )
            if not candidates:
                raise PageReadError(last_error)
            return candidates
        except Exception as error:
            last_error = f"{type(error).__name__}: {error}"
            if attempt == 0:
                pause = retry_pause(error)
                safe_print(f"    Erreur de classement; pause {pause}s puis nouvel essai.")
                time.sleep(pause)
            else:
                raise PageReadError(last_error) from error
    raise PageReadError(last_error)


def product_is_relevant(
    category: str,
    title: str,
    specifications: str = "",
) -> bool:
    if category == "laptops" and re.search(
        r"\b(?:funda|malet[ií]n|mochila|bolsa|soporte|cargador|adaptador|"
        r"docking\s+station|base\s+refrigeradora|cooling\s+pad|"
        r"bater[ií]a\s+de\s+repuesto)\b",
        title,
        re.I,
    ):
        return False
    if category == "tvs" and re.search(
        r"\b(?:cable\s+(?:hdmi|de\s+televisi[oó]n)|mando\s+a\s+distancia|"
        r"remote\s+control|soporte\s+(?:de\s+pared|para\s+(?:tv|televisor))|"
        r"wall\s+mount|antena|funda\s+para\s+(?:tv|televisor)|"
        r"protector\s+de\s+pantalla|(?:android\s+)?tv\s+box|"
        r"streaming\s+stick|chromecast|roku)\b",
        title,
        re.I,
    ):
        return False
    if category == "headphones":
        if not re.search(
            r"\b(?:auriculares|cascos|headphones?|headsets?|earbuds?|earphones?|airpods?)\b",
            title,
            re.I,
        ):
            return False
        if re.search(
            r"\b(?:funda|estuche|soporte|cable|adaptador|almohadillas|"
            r"repuesto|reemplazo|replacement|ear\s+pads|headphone\s+stand|"
            r"case\s+(?:for|only))\b",
            title,
            re.I,
        ):
            return False
    if category == "cooling":
        if not re.search(
            r"\b(?:combi|fridge[- ]freezers?|frigor[ií]ficos?|refrigeradores?|"
            r"refrigerators?|fridges?|freezers?|congelador(?:es)?)\b",
            title,
            re.I,
        ):
            return False
        if re.search(
            r"\b(?:mini[- ]?(?:fridges?|refrigerators?|frigor[ií]ficos?)|"
            r"wine\s+fridges?|beverage\s+refrigerators?|parts|accessories|"
            r"recambios|accesorios)\b",
            title,
            re.I,
        ):
            return False
    if category == "cooking":
        if not re.search(
            r"\b(?:hornos?|ovens?|hobs?|placas?\s+(?:de\s+)?(?:inducci[oó]n|gas|"
            r"vitrocer[aá]mica|cocci[oó]n)|cooktops?|cookers?|cocinas?\s+de\s+"
            r"(?:gas|inducci[oó]n|vitrocer[aá]mica))\b",
            title,
            re.I,
        ):
            return False
        if re.search(
            r"\b(?:funda|soporte|adaptador|repuesto|accesorio|accesorios|"
            r"replacement|accessories|parts)\b",
            title,
            re.I,
        ):
            return False
    if category == "laundry":
        if not re.search(
            r"\b(?:lavadoras?|secadoras?|washing\s+machines?|washer[- ]dryers?|"
            r"tumble\s+dryers?|clothes\s+dryers?)\b",
            title,
            re.I,
        ):
            return False
        if re.search(
            r"\b(?:funda|cobertor|manguera|repuesto|replacement|spare\s+part|"
            r"accesorios?|accessories|hose|drain\s+pump|bolsa|detergente)\b",
            title,
            re.I,
        ):
            return False
    if category == "kitchen":
        if not re.search(
            r"\b(?:utensilios?|menaje|cocina|kitchen(?:ware)?|cookware|"
            r"sartenes?|ollas?|cacerolas?|cuchillos?|cutlery|cucharas?|"
            r"esp[aá]tulas?|peladores?|ralladores?|moldes?|bandejas?|"
            r"reposter[ií]a|hornear|baking|food\s+storage|recipientes|"
            r"tuppers?|termos?|botellas?\s+t[eé]rmicas?)\b",
            title,
            re.I,
        ):
            return False
        if re.search(
            r"\b(?:cafetera|coffee\s+machine|freidora|air\s*fryer|"
            r"robot\s+de\s+cocina|batidora|blender|microondas|microwave|"
            r"frigor[ií]fico|nevera|refrigerador|lavavajillas|dishwasher|"
            r"horno\s+el[eé]ctrico|electric\s+oven|repuesto|replacement|"
            r"recambio|spare\s+part)\b",
            title,
            re.I,
        ):
            return False
    if category == "fitness":
        if not re.search(
            r"\b(?:fitness|gimnasio|gym|ejercicio|entrenamiento|pesas|"
            r"mancuernas?|kettlebells?|pesas?\s+rusas?|bandas?\s+el[aá]sticas?|"
            r"resistance\s+bands?|weight\s+lifting|weightlifting|"
            r"cinta\s+de\s+correr|treadmill|bicicleta\s+est[aá]tica|"
            r"exercise\s+bike|banco\s+de\s+pesas|yoga|pilates|"
            r"esterillas?|foam\s+roller|stepper|crossfit)\b",
            title,
            re.I,
        ):
            return False
        if re.search(
            r"\b(?:smartwatch|smart\s*band|fitness\s+tracker|activity\s+tracker|"
            r"wearable|pulsera(?:\s+inteligente)?|reloj\s+deportivo|"
            r"zapatillas?|sports?\s+shoes|ropa|leggings?|"
            r"camiseta|auriculares?|headphones?|suplementos?|prote[ií]na)\b",
            title,
            re.I,
        ):
            return False
    if category == "smartphones":
        if re.search(
            r"\b(?:funda|fundas|case|cases|cable|cargador|protector|"
            r"cristal templado|soporte|adaptador|bater[ií]a externa)\b",
            title,
            re.I,
        ):
            return False
        if re.search(
            r"\b(?:tel[eé]fono\s+satelital|tel[eé]fono\s+sat[eé]lite|"
            r"satellite\s+phone|dat[aá]fono|terminal\s+de\s+pago|TPV)\b",
            title,
            re.I,
        ):
            return False
        try:
            specification_rows = json.loads(specifications or "[]")
        except json.JSONDecodeError:
            specification_rows = []
        operating_system = " ".join(
            row.get("valeur", "")
            for row in specification_rows
            if re.search(
                r"sistema operativo|operating system",
                row.get("libelle", ""),
                re.I,
            )
        )
        if re.search(
            r"\b(?:kaios|mocor|rtos|nucleus|threadx|proprietary|propietari[oa])\b",
            operating_system,
            re.I,
        ):
            return False
        basic_phone_title = re.search(
            r"\b(?:teclas grandes|botones grandes|tel[eé]fono de botones|"
            r"tel[eé]fono de teclas|tel[eé]fono\s+m[oó]vil\s+para\s+personas\s+mayores|"
            r"senior\s+phone|feature\s+phone|dumb\s+phone|phoneeasy)\b",
            title,
            re.I,
        )
        smartphone_signal = re.search(
            r"\b(?:smartphone|smart\s+phone|android|ios|iphone|galaxy|pixel)\b",
            f"{title} {operating_system}",
            re.I,
        )
        if basic_phone_title and not smartphone_signal:
            return False
    return True


def amazon_device_reason(title: str) -> str:
    if re.search(
        r"\b(?:kindle|echo|fire\s*(?:tv|hd)|ring|blink|amazon\s+(?:kids|basics))\b",
        title,
        re.I,
    ):
        return "Exclu : appareil ou produit Amazon interdit"
    return ""


def page_text(soup: BeautifulSoup, selectors: str) -> str:
    node = soup.select_one(selectors)
    return node.get_text(" ", strip=True) if node else ""


def is_out_of_stock(text: str) -> bool:
    return bool(
        re.search(
            r"sin stock|no disponible|agotado|no hay ofertas|out of stock|"
            r"currently unavailable|temporalmente agotado",
            text,
            re.I,
        )
    )


def delivery_dates(text: str) -> list[date]:
    lowered = text.casefold()
    found: list[date] = []
    pattern = re.compile(
        r"\b(\d{1,2})\s+de\s+("
        + "|".join(SPANISH_MONTHS)
        + r")(?:\s+de\s+(20\d{2}))?\b",
        re.I,
    )
    for match in pattern.finditer(lowered):
        day = int(match.group(1))
        month = SPANISH_MONTHS[match.group(2).casefold()]
        year = int(match.group(3)) if match.group(3) else date.today().year
        try:
            estimated = date(year, month, day)
        except ValueError:
            continue
        if not match.group(3) and estimated < date.today():
            try:
                estimated = date(year + 1, month, day)
            except ValueError:
                continue
        found.append(estimated)
    return found


def exceeds_delivery_window(text: str) -> bool:
    if re.search(r"\b(?:4|[5-9]|\d{2,})\s*(?:-|a)\s*\d+\s*semanas?\b|\b(?:4|[5-9]|\d{2,})\s*semanas?\b", text, re.I):
        return True
    dates = delivery_dates(text)
    return bool(dates and (max(dates) - date.today()).days > 21)


def product_specifications(soup: BeautifulSoup) -> list[dict[str, str]]:
    rows = [
        row
        for row in existing.extract_specifications(soup)
        if not REVIEW_LABEL_PATTERN.search(row.get("libelle", ""))
    ]
    seen = {(row.get("libelle", ""), row.get("valeur", "")) for row in rows}

    for row in soup.select(
        "#prodDetails table tr, "
        "#technicalSpecifications_feature_div table tr, "
        "#technicalSpecifications_section_1 tr, "
        "#productDetails_techSpec_section_1 tr, "
        "#productDetails_detailBullets_sections1 tr"
    ):
        heading = row.select_one("th, .a-text-bold")
        value = row.select_one("td")
        if not heading or not value:
            continue
        label = heading.get_text(" ", strip=True).rstrip(":")
        text = value.get_text(" ", strip=True)
        key = (label, text)
        if (
            label
            and text
            and not REVIEW_LABEL_PATTERN.search(label)
            and key not in seen
        ):
            rows.append({"libelle": label, "valeur": text})
            seen.add(key)

    brand = page_text(soup, "#bylineInfo")
    if brand:
        key = ("Marque affichée", brand)
        if key not in seen:
            rows.append({"libelle": key[0], "valeur": brand})
    return rows


def scrub_reviews(html: str) -> str:
    soup = BeautifulSoup(html, "html.parser")
    for selector in REVIEW_SELECTORS:
        for node in soup.select(selector):
            node.decompose()
    for item in soup.select("tr, li"):
        heading = item.select_one("th, .a-text-bold")
        label = heading.get_text(" ", strip=True) if heading else item.get_text(" ", strip=True)
        if REVIEW_LABEL_PATTERN.search(label):
            item.decompose()
    return str(soup)


def product_record(
    page: Page,
    category: str,
    candidate: dict[str, Any],
    known_asins: set[str],
) -> tuple[dict[str, str], str]:
    asin = candidate["asin"]
    rank = candidate["rank"]
    record = empty_record(category, asin, rank, candidate["url"])
    last_error = ""

    for attempt in range(2):
        try:
            response = page.goto(
                candidate["url"],
                wait_until="domcontentloaded",
                timeout=45000,
            )
            existing.dismiss_cookie_banner(page)
            page.wait_for_timeout(1300)
            existing.dismiss_cookie_banner(page)
            if existing.is_captcha(page):
                raise PageReadError("CAPTCHA détecté sur la fiche produit.")
            if response and response.status >= 400:
                raise PageReadError(f"HTTP {response.status} sur la fiche produit.")

            existing.hydrate_page(page)
            raw_html = page.content()
            soup = BeautifulSoup(raw_html, "html.parser")
            record = existing.extract_html_record(
                raw_html,
                {
                    "asin": asin,
                    "categorie": category,
                    "rang": str(rank),
                    "url": candidate["url"],
                },
            )
            record["source"] = f"bestseller_rang_{rank}"
            if not record["titre"]:
                raise PageReadError("Titre absent de la fiche produit.")
            record["note"] = ""
            record["nb_avis"] = ""
            record["repartition_etoiles"] = ""
            record["description"] = "\n\n".join(
                existing.select_texts(
                    soup,
                    "#productDescription, #dpx-product-description_feature_div",
                )
            )
            record["caracteristiques"] = json.dumps(
                product_specifications(soup),
                ensure_ascii=False,
                separators=(",", ":"),
            )

            HTML_DIR.mkdir(parents=True, exist_ok=True)
            (HTML_DIR / f"{asin}.html").write_text(
                scrub_reviews(raw_html),
                encoding="utf-8",
            )

            reason = amazon_device_reason(record["titre"])
            if reason:
                record["statut"], record["erreur"] = "ignore", reason
                return record, reason
            if not product_is_relevant(
                category,
                record["titre"],
                record["caracteristiques"],
            ):
                reason = "Exclu : produit hors sujet pour la catégorie"
                record["statut"], record["erreur"] = "ignore", reason
                return record, reason
            if not record["prix"]:
                reason = "Exclu : aucun prix affiché sur la fiche"
                record["statut"], record["erreur"] = "ignore", reason
                return record, reason

            availability = page_text(soup, "#availability")
            if is_out_of_stock(availability):
                reason = "Exclu : produit en rupture de stock"
                record["statut"], record["erreur"] = "ignore", reason
                return record, reason

            delivery = " ".join(
                existing.select_texts(
                    soup,
                    "#deliveryBlockMessage, #mir-layout-DELIVERY_BLOCK, "
                    "#deliveryBlock_feature_div, #deliveryBlockContainer, "
                    "#deliveryMessageMirId",
                )
            )
            if exceeds_delivery_window(delivery):
                reason = "Exclu : livraison annoncée au-delà de trois semaines"
                record["statut"], record["erreur"] = "ignore", reason
                return record, reason

            image_urls = existing.extract_gallery_urls(page)
            if not image_urls:
                reason = "Exclu : aucune photo disponible"
                record["statut"], record["erreur"] = "ignore", reason
                return record, reason

            product_image_dir = IMAGE_DIR / asin
            product_image_dir.mkdir(parents=True, exist_ok=True)
            local_images: list[str] = []
            for image_url in image_urls:
                image_response = page.request.get(image_url, timeout=20000)
                if not image_response.ok:
                    raise PageReadError(
                        f"Téléchargement image HTTP {image_response.status}."
                    )
                data = image_response.body()
                extension = existing.image_extension(data)
                destination = product_image_dir / f"{len(local_images) + 1}{extension}"
                destination.write_bytes(data)
                local_images.append(str(destination.relative_to(HERE)))
            if not local_images:
                reason = "Exclu : aucune photo disponible"
                record["statut"], record["erreur"] = "ignore", reason
                return record, reason

            record["images_locales"] = json.dumps(
                local_images,
                ensure_ascii=False,
                separators=(",", ":"),
            )
            record["statut"] = "ok"
            record["erreur"] = ""
            return record, ""
        except Exception as error:
            last_error = f"{type(error).__name__}: {error}"
            if attempt == 0:
                pause = retry_pause(error)
                safe_print(
                    f"    {asin}: erreur; pause {pause}s puis nouvel essai."
                )
                time.sleep(pause)
            else:
                try:
                    HTML_DIR.mkdir(parents=True, exist_ok=True)
                    (HTML_DIR / f"{asin}.html").write_text(
                        scrub_reviews(page.content()),
                        encoding="utf-8",
                    )
                except Exception as save_error:
                    last_error += (
                        f"; HTML non sauvegardé: {type(save_error).__name__}: "
                        f"{save_error}"
                    )

    record["statut"] = "erreur"
    record["erreur"] = last_error
    return record, last_error


def plan_categories() -> list[str]:
    pattern = re.compile(r"^\| `([^`]+)` \|", re.MULTILINE)
    categories = pattern.findall((ROOT / "plan.md").read_text(encoding="utf-8"))
    ordered = [category for category in PRIORITY_ORDER if category in categories]
    ordered.extend(category for category in categories if category not in ordered)
    return ordered


def replace_mission_section(path: Path, section: str) -> None:
    start = "<!-- AMAZON BESTSELLER MISSION -->"
    end = "<!-- /AMAZON BESTSELLER MISSION -->"
    current = path.read_text(encoding="utf-8") if path.exists() else ""
    block = f"{start}\n{section.rstrip()}\n{end}"
    if start in current and end in current:
        prefix, remainder = current.split(start, 1)
        _, suffix = remainder.split(end, 1)
        updated = prefix.rstrip() + "\n\n" + block + suffix
    else:
        updated = current.rstrip() + "\n\n" + block + "\n"
    path.write_text(updated, encoding="utf-8")


def existing_mission_rows(path: Path) -> dict[str, str]:
    if not path.exists():
        return {}
    content = path.read_text(encoding="utf-8")
    start = "<!-- AMAZON BESTSELLER MISSION -->"
    end = "<!-- /AMAZON BESTSELLER MISSION -->"
    if start in content and end in content:
        content = content.split(start, 1)[1].split(end, 1)[0]
    rows: dict[str, str] = {}
    for line in content.splitlines():
        if not line.startswith("|"):
            continue
        columns = [column.strip() for column in line.strip("|").split("|")]
        if len(columns) > 1 and columns[0] not in {"Catégorie", "---"}:
            rows[columns[0]] = line
    return rows


def ordered_mission_rows(rows: dict[str, str]) -> list[str]:
    categories = plan_categories()
    ordered = [rows[category] for category in categories if category in rows]
    ordered.extend(rows[category] for category in rows if category not in categories)
    return ordered


def previous_duplicate_count(category: str) -> int:
    if not REPORT_FILE.exists():
        return 0
    content = REPORT_FILE.read_text(encoding="utf-8")
    start = "<!-- AMAZON BESTSELLER MISSION -->"
    end = "<!-- /AMAZON BESTSELLER MISSION -->"
    if start in content and end in content:
        content = content.split(start, 1)[1].split(end, 1)[0]
    row = next(
        (line for line in content.splitlines() if line.startswith(f"| {category} |")),
        "",
    )
    match = re.search(
        r"ASIN déjà présent dans l’un des fichiers historiques:\s*(\d+)",
        row,
    )
    return int(match.group(1)) if match else 0


def update_progress(
    category: str,
    state: str,
    valid_count: int,
    collected: int,
    ignored: Counter[str],
    errors: int,
    sources_used: list[str] | None = None,
    status_reason: str = "",
) -> None:
    rows = category_rows(category)
    persisted_ignored = Counter(
        row.get("erreur", "Motif non renseigné")
        for row in rows
        if row.get("statut") == "ignore"
    )
    duplicate_count = previous_duplicate_count(category) + sum(
        count for reason, count in ignored.items() if reason.startswith("ASIN déjà")
    )
    if duplicate_count:
        persisted_ignored["ASIN déjà présent dans l’un des fichiers historiques"] = duplicate_count
    ignored_total = sum(persisted_ignored.values())
    error_total = sum(row.get("statut") == "erreur" for row in rows)
    table_rows = existing_mission_rows(PROGRESS_FILE)
    for existing_category, line in table_rows.items():
        columns = [column.strip() for column in line.strip("|").split("|")]
        if len(columns) == 6:
            columns.append("—")
            table_rows[existing_category] = "| " + " | ".join(columns) + " |"

    previous_line = table_rows.get(category, "")
    previous_columns = (
        [column.strip() for column in previous_line.strip("|").split("|")]
        if previous_line
        else []
    )
    previous_sources = (
        []
        if len(previous_columns) < 7 or previous_columns[6] == "—"
        else [source.strip() for source in previous_columns[6].split(",")]
    )
    source_names = list(dict.fromkeys([*previous_sources, *(sources_used or [])]))
    sources_text = ", ".join(source_names) or "—"
    table_rows[category] = (
        f"| {category} | {state} | {valid_count} | {ignored_total} | {error_total} | "
        + (", ".join(f"{reason}: {count}" for reason, count in sorted(persisted_ignored.items())) or "—")
        + f" | {sources_text} |"
    )
    progress_lines = [
        "# Mission Top 100 Amazon.es",
        "",
        f"État : {state}. Catégorie active : `{category}`.",
        f"Produits valides enregistrés pour cette catégorie : {valid_count} / {TARGET_COUNT}.",
        f"Produits enregistrés pendant cette exécution : {collected}.",
        f"Produits ignorés cumulés : {ignored_total}.",
        f"Erreurs cumulées : {error_total}.",
    ]
    if status_reason:
        progress_lines.append(f"Motif de l’état : {status_reason}.")
    progress_lines.extend(
        [
            "Destination de livraison confirmée : Madrid 28001.",
            "",
            "| Catégorie | État | Valides | Ignorés | Erreurs | Motifs d’ignorance | Sources consultées |",
            "|---|---|---:|---:|---:|---|---|",
            *ordered_mission_rows(table_rows),
            "",
            "Aucune résolution de CAPTCHA n’est utilisée. Les HTML de cette mission sont filtrés pour ne pas conserver les avis clients.",
        ]
    )
    section = "\n".join(
        progress_lines
    )
    replace_mission_section(PROGRESS_FILE, section)


def update_report(category: str, ignored: Counter[str], errors: int) -> None:
    rows = category_rows(category)
    valid = sum(row.get("statut") == "ok" for row in rows)
    ignored_reasons = Counter(
        row.get("erreur", "Motif non renseigné")
        for row in rows
        if row.get("statut") == "ignore"
    )
    current_duplicate_count = sum(
        count
        for reason, count in ignored.items()
        if reason.startswith("ASIN déjà")
    )
    duplicate_count = previous_duplicate_count(category) + current_duplicate_count
    ignored_rows = sum(ignored_reasons.values()) + duplicate_count
    error_rows = sum(row.get("statut") == "erreur" for row in rows)
    reasons = ignored_reasons
    if duplicate_count:
        reasons["ASIN déjà présent dans l’un des fichiers historiques"] = duplicate_count
    table_rows = existing_mission_rows(REPORT_FILE)
    table_rows[category] = (
        f"| {category} | {valid} | {ignored_rows} | {error_rows} | "
        + (", ".join(f"{reason}: {count}" for reason, count in sorted(reasons.items())) or "—")
        + " |"
    )
    section = "\n".join(
        [
            "# Rapport Top 100 Amazon.es",
            "",
            "Collecte par catégorie. Destination de livraison confirmée : Madrid 28001.",
            "",
            "| Catégorie | Produits collectés | Produits ignorés | Erreurs | Motifs d’ignorance constatés |",
            "|---|---:|---:|---:|---|",
            *ordered_mission_rows(table_rows),
        ]
    )
    replace_mission_section(REPORT_FILE, section)


def collect_category(category: str, headless: bool) -> None:
    if category not in CATEGORY_CONFIG:
        raise ValueError(f"Aucune URL Amazon vérifiée n’est configurée pour {category}.")

    ensure_source_column()
    known_asins = read_asins(OUTPUT_CSV) | read_asins(SHARED_CSV)
    existing_rows = category_rows(category)
    already_valid = sum(row.get("statut") == "ok" for row in existing_rows)
    ignored: Counter[str] = Counter()
    errors = 0
    collected = 0

    if already_valid >= TARGET_COUNT:
        update_progress(category, "terminée", already_valid, collected, ignored, errors)
        update_report(category, ignored, errors)
        safe_print(f"{category}: objectif déjà atteint ({already_valid}/{TARGET_COUNT}).")
        return

    config = CATEGORY_CONFIG[category]
    source_entries = [
        {
            "url": config["primary"],
            "label": config.get("primary_label", config["primary"]),
        }
    ]
    for index, source_url in enumerate(config.get("fallbacks", [])):
        labels = config.get("fallback_labels", [])
        source_entries.append(
            {
                "url": source_url,
                "label": labels[index] if index < len(labels) else source_url,
            }
        )
    for index, source_url in enumerate(config.get("new_releases", [])):
        labels = config.get("new_release_labels", [])
        source_entries.append(
            {
                "url": source_url,
                "label": labels[index]
                if index < len(labels)
                else f"Novedades más populares — {category}",
            }
        )
    valid_count = already_valid
    sources_used: list[str] = []
    listing_errors = 0
    update_progress(
        category,
        "en cours",
        valid_count,
        collected,
        ignored,
        errors,
        sources_used,
    )
    existing_category_asins = {
        row.get("asin", "").upper()
        for row in existing_rows
        if row.get("asin")
    }
    processed_asins: set[str] = set()

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=headless)
        context = browser.new_context(
            locale="es-ES",
            viewport={"width": 1365, "height": 900},
        )
        page = context.new_page()
        try:
            first_response = page.goto(
                config["primary"],
                wait_until="domcontentloaded",
                timeout=45000,
            )
            existing.dismiss_cookie_banner(page)
            if not first_response or first_response.status >= 400:
                raise PageReadError(
                    "Impossible d’ouvrir Amazon.es pour confirmer la destination."
                )
            confirm_delivery_destination(page)

            for source_index, source in enumerate(source_entries):
                if valid_count >= TARGET_COUNT:
                    break
                source_url = source["url"]
                if source["label"] not in sources_used:
                    sources_used.append(source["label"])
                source_candidates: list[dict[str, Any]] = []
                for page_number in PAGE_NUMBERS:
                    try:
                        page_candidates = list_candidates(page, source_url, page_number)
                    except PageReadError as error:
                        errors += 1
                        listing_errors += 1
                        safe_print(f"Classement indisponible ({source_url}, page {page_number}): {error}")
                        continue
                    source_candidates.extend(page_candidates)
                    safe_print(
                        f"{category}: classement {source_index + 1}, page {page_number} "
                        f"— {len(page_candidates)} produits visibles, "
                        f"rangs {page_candidates[0]['rank']}–{page_candidates[-1]['rank']}."
                    )
                    time.sleep(random.uniform(1.5, 3.5))

                for candidate in source_candidates:
                    if valid_count >= TARGET_COUNT:
                        break
                    asin = candidate["asin"]
                    if asin in existing_category_asins:
                        continue
                    if asin in processed_asins:
                        ignored["ASIN déjà rencontré dans ce classement"] += 1
                        continue
                    if asin in known_asins:
                        ignored["ASIN déjà présent dans l’un des fichiers historiques"] += 1
                        continue

                    safe_print(
                        f"{category} rank {candidate['rank']} {asin}: collecte de la fiche."
                    )
                    record, reason = product_record(page, category, candidate, known_asins)
                    record["source"] = f"bestseller_rang_{candidate['rank']}"
                    append_record(record)
                    known_asins.add(asin)
                    processed_asins.add(asin)
                    if record["statut"] == "ok":
                        collected += 1
                        valid_count += 1
                    elif record["statut"] == "ignore":
                        ignored[reason] += 1
                    else:
                        errors += 1
                    update_progress(
                        category,
                        "en cours",
                        valid_count,
                        collected,
                        ignored,
                        errors,
                        sources_used,
                    )
                    time.sleep(random.uniform(1.5, 3.5))
                update_progress(
                    category,
                    "en cours",
                    valid_count,
                    collected,
                    ignored,
                    errors,
                    sources_used,
                )
                if valid_count < TARGET_COUNT and source_index + 1 < len(source_entries):
                    safe_print(
                        f"{category}: objectif non atteint; essai du classement de complément."
                    )
        finally:
            context.close()
            browser.close()

    if valid_count >= TARGET_COUNT:
        final_state = "terminée"
        status_reason = ""
    elif listing_errors == 0:
        final_state = "épuisée"
        status_reason = (
            "tous les classements Best Sellers voisins et toutes les nouveautés "
            "configurées ont été parcourus sans atteindre 100 produits valides"
        )
    else:
        final_state = "partielle"
        status_reason = (
            "une ou plusieurs pages de classement sont restées indisponibles; "
            "l’épuisement des sources n’est pas confirmé"
        )
    update_progress(
        category,
        final_state,
        valid_count,
        collected,
        ignored,
        errors,
        sources_used,
        status_reason,
    )
    update_report(category, ignored, errors)
    safe_print(
        f"{category}: {final_state}, {valid_count}/{TARGET_COUNT} produits valides, "
        f"{sum(ignored.values())} ignorés, {errors} erreurs."
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Collecte un classement Amazon.es Best Sellers pour une catégorie NOVAVOX."
    )
    parser.add_argument("--category", required=True, choices=sorted(CATEGORY_CONFIG))
    parser.add_argument("--headless", action="store_true")
    args = parser.parse_args()
    collect_category(args.category, args.headless)


if __name__ == "__main__":
    main()
