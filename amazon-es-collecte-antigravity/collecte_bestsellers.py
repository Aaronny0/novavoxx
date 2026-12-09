from __future__ import annotations

import argparse
import csv
import json
import random
import re
import sys
import time
from collections import Counter
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from bs4 import BeautifulSoup
from playwright.sync_api import (
    Page,
    TimeoutError as PlaywrightTimeoutError,
    sync_playwright,
)

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
COPILOT_DIR = ROOT / "amazon-es-collecte"
COPILOT_OUTPUT_CSV = COPILOT_DIR / "fiches.csv"
OUTPUT_CSV = HERE / "fiches.csv"
HTML_DIR = HERE / "html"
IMAGE_DIR = HERE / "images"
PROGRESS_FILE = HERE / "progression.md"
REPORT_FILE = HERE / "rapport.md"

TARGET_PER_CATEGORY = 100

CSV_FIELDS = [
    "asin",
    "categorie",
    "rang",
    "titre",
    "prix",
    "prix_barre",
    "note",
    "nb_avis",
    "repartition_etoiles",
    "vendeur",
    "expediteur",
    "disponibilite",
    "etat",
    "puces",
    "description",
    "caracteristiques",
    "variantes",
    "images_locales",
    "url",
    "statut",
    "erreur",
    "source",
]

TITLE_SELECTOR = (
    "#productTitle, #title, h1 #title span, "
    '[data-feature-name="title"], h1 span.a-size-large, '
    "#mas-atf-product-title-revamp, #btAsinTitle"
)

CAPTCHA_MARKERS = (
    "captcha",
    "enter the characters you see below",
    "robot check",
    "sorry, we just need to make sure you're not a robot",
    "validatecaptcha",
)

VARIATION_SELECTORS = (
    "#variation_size_name",
    "#variation_color_name",
    "#variation_style_name",
    "#variation_pattern_name",
    "#variation_item_package_quantity",
    "#variation_material_name",
    "#inline-twister-row-size_name",
    "#inline-twister-row-color_name",
    "#inline-twister-row-style_name",
    "#inline-twister-row-pattern_name",
    "#inline-twister-row-material_name",
)

# Exact order of passage requested by user
CATEGORIES: list[dict[str, Any]] = [
    {
        "code": "outerwear",
        "label": "Abrigos y chaquetas (doudounes, parkas, manteaux Noël)",
        "urls": [
            "https://www.amazon.es/gp/bestsellers/fashion/3074066031",
            "https://www.amazon.es/gp/bestsellers/fashion/3074043031",
            "https://www.amazon.es/gp/bestsellers/fashion/3074068031",
            "https://www.amazon.es/gp/bestsellers/fashion/3074046031",
        ],
    },
    {
        "code": "knitwear",
        "label": "Jerséis y cárdigans (pulls de Noël)",
        "urls": [
            "https://www.amazon.es/gp/bestsellers/fashion/3074064031",
            "https://www.amazon.es/gp/bestsellers/fashion/3074042031",
        ],
    },
    {
        "code": "winter-accessories",
        "label": "Accessoires d'hiver (bonnets, écharpes, gants, pyjamas, chaussons)",
        "urls": [
            "https://www.amazon.es/gp/bestsellers/fashion/3074166031",
            "https://www.amazon.es/gp/bestsellers/fashion/3074235031",
            "https://www.amazon.es/gp/bestsellers/fashion/3074242031",
            "https://www.amazon.es/gp/bestsellers/fashion/3074171031",
            "https://www.amazon.es/gp/bestsellers/fashion/3074245031",
            "https://www.amazon.es/gp/bestsellers/fashion/3074044031",
            "https://www.amazon.es/gp/bestsellers/fashion/21695420031",
            "https://www.amazon.es/gp/bestsellers/fashion/2008265031",
            "https://www.amazon.es/gp/bestsellers/fashion/2008202031",
        ],
    },
    {
        "code": "fitness",
        "label": "Fitness y ejercicio (musculation, haltères, tapis, yoga)",
        "urls": [
            "https://www.amazon.es/gp/bestsellers/sports/2928767031",
            "https://www.amazon.es/gp/bestsellers/sports/2928495031",
            "https://www.amazon.es/gp/bestsellers/sports/2928772031",
            "https://www.amazon.es/gp/bestsellers/sports/2928769031",
        ],
    },
    {
        "code": "cardio",
        "label": "Máquinas de cardio (tapis de course, vélos, rameurs, elliptiques)",
        "urls": [
            "https://www.amazon.es/gp/bestsellers/sports/2928768031",
            "https://www.amazon.es/gp/bestsellers/sports/2928763031",
            "https://www.amazon.es/gp/bestsellers/sports/2928771031",
        ],
    },
    {
        "code": "sportswear",
        "label": "Ropa deportiva",
        "urls": [
            "https://www.amazon.es/gp/bestsellers/sports/2928521031",
            "https://www.amazon.es/gp/bestsellers/fashion/2949382031",
            "https://www.amazon.es/gp/bestsellers/fashion/2949359031",
        ],
    },
    {
        "code": "shoes",
        "label": "Zapatos (baskets, bottes d'hiver)",
        "urls": [
            "https://www.amazon.es/gp/bestsellers/fashion/17516456031",
            "https://www.amazon.es/gp/bestsellers/fashion/17516457031",
            "https://www.amazon.es/gp/bestsellers/fashion/2008256031",
            "https://www.amazon.es/gp/bestsellers/fashion/2008195031",
            "https://www.amazon.es/gp/bestsellers/sports/2928484031",
        ],
    },
    {
        "code": "women",
        "label": "Moda mujer (robes, pantalons, hauts)",
        "urls": [
            "https://www.amazon.es/gp/bestsellers/fashion/3074074031",
            "https://www.amazon.es/gp/bestsellers/fashion/3074063031",
            "https://www.amazon.es/gp/bestsellers/fashion/3074055031",
            "https://www.amazon.es/gp/bestsellers/fashion/3074028031",
        ],
    },
    {
        "code": "men",
        "label": "Moda hombre (chemises, pantalons, sweats)",
        "urls": [
            "https://www.amazon.es/gp/bestsellers/fashion/3074036031",
            "https://www.amazon.es/gp/bestsellers/fashion/3074041031",
            "https://www.amazon.es/gp/bestsellers/fashion/3074042031",
            "https://www.amazon.es/gp/bestsellers/fashion/3074027031",
        ],
    },
    {
        "code": "kids",
        "label": "Moda infantil",
        "urls": [
            "https://www.amazon.es/gp/bestsellers/fashion/5518992031",
            "https://www.amazon.es/gp/bestsellers/fashion/5518993031",
            "https://www.amazon.es/gp/bestsellers/fashion/5518994031",
        ],
    },
    {
        "code": "outdoor",
        "label": "Camping y senderismo",
        "urls": [
            "https://www.amazon.es/gp/bestsellers/sports/2928471031",
            "https://www.amazon.es/gp/bestsellers/sports/2928497031",
        ],
    },
    {
        "code": "team-sports",
        "label": "Fútbol y baloncesto",
        "urls": [
            "https://www.amazon.es/gp/bestsellers/sports/2928501031",
            "https://www.amazon.es/gp/bestsellers/sports/2928475031",
            "https://www.amazon.es/gp/bestsellers/sports/2928500031",
            "https://www.amazon.es/gp/bestsellers/sports/2928532031",
        ],
    },
    {
        "code": "racket-sports",
        "label": "Pádel y tenis",
        "urls": [
            "https://www.amazon.es/gp/bestsellers/sports/2928518031",
            "https://www.amazon.es/gp/bestsellers/sports/2928529031",
            "https://www.amazon.es/gp/bestsellers/sports/2928482031",
            "https://www.amazon.es/gp/bestsellers/sports/2928515031",
        ],
    },
    {
        "code": "water-sports",
        "label": "Natación y deportes acuáticos",
        "urls": [
            "https://www.amazon.es/gp/bestsellers/sports/2928741031",
            "https://www.amazon.es/gp/bestsellers/sports/2928491031",
        ],
    },
]

SPANISH_MONTHS = {
    "enero": 1, "ene": 1,
    "febrero": 2, "feb": 2,
    "marzo": 3, "mar": 3,
    "abril": 4, "abr": 4,
    "mayo": 5, "may": 5,
    "junio": 6, "jun": 6,
    "julio": 7, "jul": 7,
    "agosto": 8, "ago": 8,
    "septiembre": 9, "sep": 9, "sept": 9,
    "octubre": 10, "oct": 10,
    "noviembre": 11, "nov": 11,
    "diciembre": 12, "dic": 12,
}


def safe_print(message: str) -> None:
    encoding = sys.stdout.encoding or "utf-8"
    rendered = message.encode(encoding, errors="backslashreplace").decode(encoding)
    sys.stdout.write(rendered + "\n")
    sys.stdout.flush()


def json_cell(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")) if value else ""


def ensure_csv_schema() -> None:
    OUTPUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    if not OUTPUT_CSV.exists() or OUTPUT_CSV.stat().st_size == 0:
        with OUTPUT_CSV.open("w", encoding="utf-8-sig", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=CSV_FIELDS, delimiter=";")
            writer.writeheader()
            stream.flush()
        return

    with OUTPUT_CSV.open("r", encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream, delimiter=";")
        existing_fields = list(reader.fieldnames or [])
        rows = list(reader)

    if existing_fields == CSV_FIELDS:
        return

    with OUTPUT_CSV.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=CSV_FIELDS, delimiter=";")
        writer.writeheader()
        for row in rows:
            writer.writerow({field: row.get(field, "") for field in CSV_FIELDS})
        stream.flush()


def read_all_known_asins() -> set[str]:
    asins: set[str] = set()
    for path in (OUTPUT_CSV, COPILOT_OUTPUT_CSV):
        if path.exists():
            with path.open(encoding="utf-8-sig", newline="") as stream:
                for row in csv.DictReader(stream, delimiter=";"):
                    asin = (row.get("asin") or "").strip()
                    if asin:
                        asins.add(asin)
    return asins


def read_category_counts() -> dict[str, dict[str, int]]:
    counts: dict[str, dict[str, int]] = {}
    if not OUTPUT_CSV.exists():
        return counts
    with OUTPUT_CSV.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream, delimiter=";"):
            source = (row.get("source") or "").strip()
            if not source.startswith("bestseller_rang_"):
                continue
            cat = (row.get("categorie") or "").strip()
            st = (row.get("statut") or "").strip()
            bucket = counts.setdefault(cat, {"ok": 0, "erreur": 0, "ignore": 0, "total": 0})
            bucket["total"] += 1
            if st in bucket:
                bucket[st] += 1
    return counts


def select_text(soup: BeautifulSoup, selectors: str) -> str:
    node = soup.select_one(selectors)
    return node.get_text(" ", strip=True) if node else ""


def select_first_nonempty(soup: BeautifulSoup, selectors: tuple[str, ...]) -> str:
    for selector in selectors:
        for node in soup.select(selector):
            text = node.get_text(" ", strip=True)
            if text:
                return text
    return ""


def select_texts(soup: BeautifulSoup, selectors: str) -> list[str]:
    values: list[str] = []
    seen: set[str] = set()
    for node in soup.select(selectors):
        value = node.get_text(" ", strip=True)
        if value and value not in seen:
            values.append(value)
            seen.add(value)
    return values


def is_captcha(page: Page) -> bool:
    title = (page.title() or "").lower()
    url = page.url.lower()
    try:
        body = page.locator("body").inner_text(timeout=3000).lower()
    except PlaywrightTimeoutError:
        body = ""
    return any(marker in title or marker in url or marker in body for marker in CAPTCHA_MARKERS)


def dismiss_cookie_banner(page: Page) -> None:
    for selector in (
        "#sp-cc-rejectall-link",
        "#sp-cc-rejectall",
        "#sp-cc-accept",
        "input[name='accept']",
    ):
        button = page.locator(selector).first
        if button.count() and button.is_visible():
            button.click(timeout=3000)
            page.wait_for_timeout(300)
            return


def set_delivery_postal_code(page: Page, postal_code: str) -> None:
    delivery = page.locator("#nav-global-location-popover-link")
    delivery.wait_for(state="visible", timeout=10000)
    if postal_code in delivery.inner_text(timeout=3000):
        return

    delivery.click(timeout=5000)
    postal_input = page.locator("#GLUXZipUpdateInput")
    postal_input.wait_for(state="visible", timeout=10000)
    postal_input.click(timeout=5000)
    page.wait_for_timeout(200)
    postal_input.fill(postal_code)
    page.wait_for_timeout(200)
    page.locator("#GLUXZipUpdate").click(timeout=5000)
    confirmation = page.locator("#GLUXZipConfirmationSection")
    try:
        confirmation.wait_for(state="visible", timeout=10000)
    except PlaywrightTimeoutError as error:
        message = select_text(
            BeautifulSoup(page.content(), "html.parser"),
            "#GLUXZipServerError, #GLUXZipError",
        )
        confirmation_text = confirmation.inner_text(timeout=3000)
        if postal_code not in confirmation_text:
            raise RuntimeError(
                f"Amazon.es n'a pas confirmé le code postal {postal_code}"
                + (f" : {message}" if message else "")
            ) from error

    blocker = page.locator(".glux-desktop-ui-blocker")
    if blocker.count():
        try:
            blocker.wait_for(state="hidden", timeout=5000)
        except PlaywrightTimeoutError:
            pass

    done_button = page.get_by_role(
        "button",
        name=re.compile(r"^(hecho|done)$", re.IGNORECASE),
    ).last
    if done_button.count() and done_button.is_visible():
        try:
            done_button.click(timeout=5000)
        except PlaywrightTimeoutError:
            done_button.click(timeout=5000, force=True)
    else:
        close_button = page.locator(
            "button.a-button-close[data-action='a-popover-close']"
        ).last
        if close_button.count() and close_button.is_visible():
            close_button.click(timeout=5000)

    delivery_text = delivery.inner_text(timeout=3000)
    if postal_code not in delivery_text:
        try:
            page.wait_for_function(
                "(postalCode) => "
                "document.querySelector('#nav-global-location-popover-link')"
                "?.innerText.includes(postalCode)",
                arg=postal_code,
                timeout=10000,
            )
        except PlaywrightTimeoutError:
            page.reload(wait_until="domcontentloaded", timeout=30000)
            page.wait_for_function(
                "(postalCode) => "
                "document.querySelector('#nav-global-location-popover-link')"
                "?.innerText.includes(postalCode)",
                arg=postal_code,
                timeout=10000,
            )


def hydrate_page(page: Page) -> None:
    previous_height = 0
    stable = 0
    for _ in range(10):
        height = page.evaluate("() => document.body.scrollHeight")
        page.evaluate("() => window.scrollTo(0, document.body.scrollHeight)")
        page.wait_for_timeout(300)
        current_height = page.evaluate("() => document.body.scrollHeight")
        if current_height == previous_height == height:
            stable += 1
            if stable >= 2:
                break
        else:
            stable = 0
        previous_height = current_height
    page.evaluate("() => window.scrollTo(0, 0)")


def handle_continue_shopping(page: Page, page_url: str) -> bool:
    for selector in (
        'button:has-text("Continuar comprando")',
        'a:has-text("Continuar comprando")',
        'input[value*="Continuar comprando" i]',
    ):
        btn = page.locator(selector).first
        if btn.count() and btn.is_visible():
            btn.click(timeout=5000)
            page.wait_for_timeout(1000)
            page.goto(page_url, wait_until="domcontentloaded", timeout=45000)
            dismiss_cookie_banner(page)
            page.wait_for_timeout(700)
            return True
    return False


def extract_title(soup: BeautifulSoup) -> str:
    title = select_text(
        soup,
        "#productTitle, #title, h1 #title span, "
        '[data-feature-name="title"], h1 span.a-size-large',
    )
    if title:
        return title
    meta_title = soup.select_one('meta[property="og:title"]')
    if meta_title and meta_title.get("content", "").strip():
        return meta_title.get("content", "").strip()
    return select_text(soup, "#btAsinTitle, #mas-atf-product-title-revamp")


def extract_price(soup: BeautifulSoup) -> tuple[str, str]:
    price = select_first_nonempty(
        soup,
        (
            "#corePriceDisplay_desktop_feature_div .priceToPay .a-offscreen",
            "#corePrice_feature_div .priceToPay .a-offscreen",
            "#corePrice_feature_div .a-price .a-offscreen",
            "#corePriceDisplay_desktop_feature_div .a-price .a-offscreen",
            "#apex_desktop .a-price .a-offscreen",
            "#corePrice_feature_div .a-offscreen",
            "#corePriceDisplay_desktop_feature_div .a-offscreen",
            "#apex_desktop .apex-core-price-identifier .a-offscreen",
            "#apex_desktop .apex-pricetopay-value .a-offscreen",
            "#actualPriceValue",
            "#priceblock_ourprice",
            "#priceblock_dealprice",
        ),
    )
    if not price:
        twister = soup.select_one("#twister-plus-inline-twister")
        if twister:
            match = re.search(
                r"\d[\d\.]*,\d{2}\s*(?:€|EUR)",
                twister.get_text(" ", strip=True),
            )
            if match:
                price = match.group(0).replace("  ", " ").strip()
    struck = select_first_nonempty(
        soup,
        (
            "#corePriceDisplay_desktop_feature_div .basisPrice .a-offscreen",
            "#corePrice_feature_div .basisPrice .a-offscreen",
            "#corePrice_feature_div .a-text-price .a-offscreen",
            "#apex_desktop .basisPrice .a-offscreen",
            "#apex_desktop .a-text-price .a-offscreen",
            "#priceblock_listprice",
        ),
    )
    return price, struck


def extract_parent_asin(html: str) -> str:
    match = re.search(r'"parentAsin"\s*:\s*"([A-Z0-9]{10})"', html)
    return match.group(1) if match else ""


def extract_specifications(soup: BeautifulSoup) -> list[dict[str, str]]:
    specifications: list[dict[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for row in soup.select(
        "#productDetails_techSpec_section_1 tr, "
        "#productDetails_techSpec_section_2 tr, "
        "#productDetails_detailBullets_sections1 tr, "
        "#productDetails_db_sections tr, "
        "#technicalSpecifications_feature_div tr, "
        "#poExpander tr, "
        "table.a-normal.a-spacing-micro tr, "
        "#detailBullets_feature_div li, "
        "#productFactsDesktop_feature_div .product-facts-detail, "
        "#masTechnicalDetails-btf > div"
    ):
        heading = row.select_one("th, .a-text-bold, .a-col-left")
        value = row.select_one("td, .a-col-right")
        if heading and value and (value is heading or heading in value.descendants):
            # Label and value sit in two <td>: take the cell that does not hold the label.
            value = value.find_next_sibling(["td", "span", "div"])
        if heading and not value:
            value = heading.find_next_sibling("span")
        if heading and value:
            label = heading.get_text(" ", strip=True).rstrip(":")
            text = value.get_text(" ", strip=True)
        else:
            text = row.get_text(" ", strip=True)
            parts = re.split(r"\s*:\s*", text, maxsplit=1)
            label, text = (parts[0], parts[1]) if len(parts) == 2 else ("", text)
        key = (label, text)
        if text and key not in seen:
            specifications.append({"libelle": label, "valeur": text})
            seen.add(key)
    return specifications


def extract_variations(soup: BeautifulSoup) -> list[dict[str, Any]]:
    variations: list[dict[str, Any]] = []
    for selector in VARIATION_SELECTORS:
        for group in soup.select(selector):
            title = group.select_one("label, .a-form-label, .dimension-label, .a-row")
            label = title.get_text(" ", strip=True) if title else group.get("id", "")
            sub = BeautifulSoup(str(group), "html.parser")
            if "inline-twister-row-color" in selector:
                options = [
                    img.get("alt", "").strip()
                    for img in sub.select("img[alt]")
                    if img.get("alt", "").strip()
                ]
            elif "inline-twister-row-" in selector:
                options = select_texts(
                    sub,
                    ".swatch-title-text-display, li[data-asin] .a-button-text, li[title], li[aria-label]",
                )
            else:
                options = select_texts(
                    sub,
                    "li[title], li[aria-label], option, .swatchAvailable, .swatchSelect, .a-button-text",
                )
            text = group.get_text(" ", strip=True)
            if label or text or options:
                variations.append({"libelle": label, "options": options, "texte": text})
    return variations


def extract_merchant_info(soup: BeautifulSoup) -> tuple[str, str]:
    box = soup.select_one("#merchantInfoFeature_feature_div")
    if not box:
        return "", ""
    label = select_text(box, ".offer-display-feature-label").casefold()
    value = select_text(box, ".offer-display-feature-text-message, .odf-popover-overflow-wrap")
    if not value:
        return "", ""
    has_seller = "vendedor" in label or "sold by" in label or "seller" in label
    has_fulfiller = "remitente" in label or "ships from" in label or "fulfill" in label or "dispatch" in label
    return (value if has_seller else "", value if has_fulfiller else "")


def excluded_reason(soup: BeautifulSoup, title: str, brand: str, availability: str, price: str) -> str:
    combined = f"{title} {brand}".casefold()
    if re.search(
        r"\b(?:amazon\s+)?(?:kindle|echo(?:\s+(?:dot|show|pop|studio))?|"
        r"fire\s*tv|fire\s*hd|ring(?:\s+(?:video|battery|doorbell|intercom))?|"
        r"blink(?:\s+(?:mini|outdoor|indoor|video))?|amazon\s+kids|"
        r"amazon\s*basics|amazon\s*essentials)\b",
        combined,
    ):
        return "Exclu : appareil Amazon ou Amazon Basics / Essentials"
    if re.search(
        r"\b(?:ebook|e-book|kindle edition|libro electr[oó]nico|"
        r"tarjeta regalo|gift card|cheque regalo|aplicaci[oó]n digital|"
        r"appstore|suscripci[oó]n digital|contenido digital)\b",
        combined,
    ):
        return "Exclu : produit numérique / carte cadeau"

    if not price:
        return "Exclu : aucun prix affiché"

    avail_low = availability.casefold()
    if any(
        marker in avail_low
        for marker in (
            "no disponible",
            "temporalmente sin stock",
            "agotado",
            "currently unavailable",
            "sin stock",
        )
    ):
        return "Exclu : produit en rupture de stock"

    delivery_text = select_text(
        soup,
        "#mir-layout-DELIVERY_BLOCK, #deliveryBlockMessage, #availability",
    ).casefold()
    if re.search(
        r"\b(?:1\s*a\s*[23]\s*meses|[2-9]\s*meses|de\s*[3-9]\s*a\s*[4-9]\s*semanas|"
        r"[4-9]\s*semanas|env[ií]o\s+en\s+[12]\s+a\s+[23]\s+meses)\b",
        delivery_text,
    ):
        return "Exclu : délai de livraison supérieur à 3 semaines"

    now = datetime.now()
    for day_str, month_str in re.findall(r"(\d{1,2})\s+de\s+([a-záéíóú]+)", delivery_text):
        month = SPANISH_MONTHS.get(month_str)
        if not month:
            continue
        day = int(day_str)
        year = now.year
        if month < now.month - 1:
            year += 1
        try:
            target_date = datetime(year, month, day)
        except ValueError:
            continue
        if (target_date - now) > timedelta(days=21):
            return f"Exclu : livraison > 3 semaines ({day} {month_str})"

    return ""


def upgrade_thumbnail_url(url: str) -> str:
    return re.sub(r"\._[^.]+_\.(jpg|jpeg|png|webp)$", r"._AC_SL1500_.\1", url)


def extract_gallery_urls(page: Page) -> list[str]:
    candidates: list[str] = []
    seen_assets: set[str] = set()

    def add_candidate(url: str) -> None:
        if not url:
            return
        match = re.search(
            r"/images/I/([^./]+)(?:\._[^/]+)?\.(?:jpg|jpeg|png|webp)(?:\?.*)?$",
            url,
            re.IGNORECASE,
        )
        asset = match.group(1) if match else url
        if asset not in seen_assets:
            candidates.append(url)
            seen_assets.add(asset)

    main = page.locator("#landingImage, #js-masrw-main-image").first
    if main.count():
        add_candidate(main.get_attribute("data-old-hires") or "")
        add_candidate(main.get_attribute("src") or "")

    thumbnails = page.locator(
        "#altImages li.imageThumbnail:not(.videoThumbnail), "
        "#masrw-screenshot-thumbs-image li.masrw-thumb-card"
    )
    for index in range(thumbnails.count()):
        item = thumbnails.nth(index)
        image = item.locator("img").first
        thumb_url = image.get_attribute("src") or ""
        try:
            item.scroll_into_view_if_needed(timeout=2500)
            item.hover(timeout=2500)
            page.wait_for_timeout(150)
            item.click(timeout=2500, force=True)
            page.wait_for_timeout(200)
        except PlaywrightTimeoutError:
            pass

        main = page.locator("#landingImage, #js-masrw-main-image").first
        if main.count():
            add_candidate(main.get_attribute("data-old-hires") or "")
            dynamic = main.get_attribute("data-a-dynamic-image") or ""
            if dynamic:
                try:
                    image_map = json.loads(dynamic)
                except json.JSONDecodeError:
                    image_map = {}
                if image_map:
                    best = max(image_map.items(), key=lambda it: it[1][0] * it[1][1])[0]
                    add_candidate(best)
        if thumb_url:
            add_candidate(upgrade_thumbnail_url(thumb_url))

        if page.locator("img.fullscreen").count():
            page.keyboard.press("Escape")
            page.wait_for_timeout(150)

    if not candidates:
        for url in page.locator('meta[property="og:image"]').evaluate_all(
            "els => els.map(el => el.content).filter(Boolean)"
        ):
            add_candidate(url)
    return candidates


def image_extension(data: bytes) -> str:
    if data.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    raise ValueError("Format image non reconnu")


def save_images(page: Page, asin: str, urls: list[str]) -> list[str]:
    asin_dir = IMAGE_DIR / asin
    asin_dir.mkdir(parents=True, exist_ok=True)
    saved: list[str] = []
    for url in urls:
        response = page.request.get(url, timeout=15000)
        if not response.ok:
            continue
        data = response.body()
        try:
            extension = image_extension(data)
        except ValueError:
            continue
        destination = asin_dir / f"{asin}_{len(saved) + 1}{extension}"
        destination.write_bytes(data)
        saved.append(str(destination.relative_to(HERE)))
    return saved


def save_html(asin: str, html: str) -> None:
    HTML_DIR.mkdir(parents=True, exist_ok=True)
    (HTML_DIR / f"{asin}.html").write_text(html, encoding="utf-8")


def empty_record(asin: str, category: str, rank: int, url: str) -> dict[str, str]:
    return {
        "asin": asin,
        "categorie": category,
        "rang": str(rank),
        "titre": "",
        "prix": "",
        "prix_barre": "",
        "note": "",
        "nb_avis": "",
        "repartition_etoiles": "",
        "vendeur": "",
        "expediteur": "",
        "disponibilite": "",
        "etat": "",
        "puces": "",
        "description": "",
        "caracteristiques": "",
        "variantes": "",
        "images_locales": "",
        "url": url,
        "statut": "erreur",
        "erreur": "",
        "source": f"bestseller_rang_{rank}",
    }


def parse_product_html(
    html: str,
    asin: str,
    category: str,
    rank: int,
    url: str,
    local_images: list[str],
) -> tuple[dict[str, str], str]:
    record = empty_record(asin, category, rank, url)
    soup = BeautifulSoup(html, "html.parser")
    title = extract_title(soup)
    brand = select_text(soup, "#bylineInfo")
    price, struck = extract_price(soup)
    availability = select_text(soup, "#availability")
    parent_asin = extract_parent_asin(html) or asin

    record["titre"] = title
    record["prix"] = price
    record["prix_barre"] = struck
    rating = soup.select_one("#acrPopover")
    record["note"] = (
        (rating.get("aria-label", "").strip() if rating else "")
        or (rating.get_text(" ", strip=True) if rating else "")
    )
    record["nb_avis"] = select_text(soup, "#acrCustomerReviewText")
    record["disponibilite"] = availability
    merchant_seller, merchant_fulfiller = extract_merchant_info(soup)
    record["vendeur"] = select_text(soup, "#sellerProfileTriggerId, #sellerProfileTriggerId a") or merchant_seller
    record["expediteur"] = select_text(soup, "#fulfillerInfoFeature_feature_div") or merchant_fulfiller
    record["etat"] = select_text(soup, "#condition, #conditionDescription, #desktop_buybox #conditionDescription")
    record["puces"] = json_cell(select_texts(soup, "#feature-bullets li, #mas-product-feature li"))

    descriptions = select_texts(
        soup,
        "#productDescription, #bookDescription_feature_div, #aplus_feature_div, #dpx-product-description_feature_div",
    )
    record["description"] = "\n\n".join(descriptions)

    histogram = [
        {"libelle": node.get("aria-label", "").strip(), "texte": node.get_text(" ", strip=True)}
        for node in soup.select('[data-hook="histogram-row"], #histogramTable a[aria-label]')
    ]
    record["repartition_etoiles"] = json_cell(histogram)

    specifications = extract_specifications(soup)
    if brand:
        specifications.append({"libelle": "Marca", "valeur": brand})
    variations = extract_variations(soup)
    for var in variations:
        if var.get("options"):
            specifications.append({
                "libelle": f"Opciones ({var.get('libelle', '')})",
                "valeur": ", ".join(var["options"]),
            })
    record["caracteristiques"] = json_cell(specifications)
    record["variantes"] = json_cell(variations)
    record["images_locales"] = json_cell(local_images)

    reason = excluded_reason(soup, title, brand, availability, price)
    if reason:
        record["statut"] = "ignore"
        record["erreur"] = reason
    elif not title:
        record["statut"] = "erreur"
        record["erreur"] = "Titre absent"
    elif not local_images:
        record["statut"] = "ignore"
        record["erreur"] = "Exclu : aucune photo disponible"
    else:
        record["statut"] = "ok"
        record["erreur"] = ""
    return record, parent_asin


def collect_bestseller_asins(page: Page, base_url: str) -> list[tuple[str, str]]:
    """Collect ASINs and titles from page 1 and page 2 of a Best Sellers category."""
    results: list[tuple[str, str]] = []
    seen: set[str] = set()
    for pg in (1, 2):
        url = base_url if pg == 1 else f"{base_url}?pg=2"
        for attempt in range(2):
            page.goto(url, wait_until="domcontentloaded", timeout=45000)
            dismiss_cookie_banner(page)
            page.wait_for_timeout(1200)
            if is_captcha(page):
                safe_print(f"    CAPTCHA sur classement {url} — pause 60s et nouvel essai")
                time.sleep(60)
                continue
            break

        for _ in range(5):
            page.evaluate("() => window.scrollBy(0, 1200)")
            page.wait_for_timeout(400)

        items = page.locator("[data-asin]").evaluate_all(
            """els => els.map(el => ({
                asin: el.getAttribute('data-asin') || '',
                title: el.innerText || ''
            }))"""
        )
        for item in items:
            asin = (item.get("asin") or "").strip()
            title = (item.get("title") or "").strip()
            if len(asin) == 10 and asin not in seen:
                seen.add(asin)
                results.append((asin, title))
        time.sleep(random.uniform(1.5, 2.5))
    return results


def collect_one_product(
    page: Page,
    asin: str,
    category: str,
    rank: int,
    seen_parents: set[str],
) -> tuple[dict[str, str], str]:
    page_url = f"https://www.amazon.es/dp/{asin}"
    for attempt in range(2):
        try:
            response = page.goto(page_url, wait_until="domcontentloaded", timeout=45000)
            dismiss_cookie_banner(page)
            handle_continue_shopping(page, page_url)
            page.wait_for_timeout(700)

            if is_captcha(page):
                if attempt == 0:
                    safe_print(f"    CAPTCHA sur {asin} — pause 60s puis 1 nouvelle tentative")
                    time.sleep(60)
                    continue
                save_html(asin, page.content())
                rec = empty_record(asin, category, rank, page_url)
                rec["statut"] = "captcha"
                rec["erreur"] = "CAPTCHA après nouvelle tentative"
                return rec, asin

            if response and response.status >= 400:
                if attempt == 0:
                    time.sleep(60)
                    continue
                save_html(asin, page.content())
                rec = empty_record(asin, category, rank, page_url)
                rec["statut"] = "erreur"
                rec["erreur"] = f"HTTP {response.status}"
                return rec, asin

            title_loc = (
                page.locator(TITLE_SELECTOR)
                .filter(has_text=re.compile(r"\S"))
                .first
            )
            title_loc.wait_for(state="visible", timeout=25000)
            break
        except Exception as error:
            if attempt == 0:
                safe_print(f"    Erreur sur {asin} ({type(error).__name__}) — pause 60s et nouvel essai")
                time.sleep(60)
                continue
            rec = empty_record(asin, category, rank, page_url)
            rec["statut"] = "erreur"
            rec["erreur"] = f"{type(error).__name__}: {error}"
            return rec, asin

    hydrate_page(page)
    html = page.content()
    save_html(asin, html)
    soup = BeautifulSoup(html, "html.parser")
    parent_asin = extract_parent_asin(html) or asin
    if parent_asin in seen_parents:
        rec = empty_record(asin, category, rank, page_url)
        rec["statut"] = "ignore"
        rec["erreur"] = f"Exclu : variante du même modèle ({parent_asin})"
        return rec, parent_asin

    title = extract_title(soup)
    brand = select_text(soup, "#bylineInfo")
    price, _ = extract_price(soup)
    availability = select_text(soup, "#availability")
    reason = excluded_reason(soup, title, brand, availability, price)
    if reason:
        rec, _ = parse_product_html(html, asin, category, rank, page_url, [])
        return rec, parent_asin

    image_urls = extract_gallery_urls(page)
    local_images = save_images(page, asin, image_urls)
    rec, parent_asin = parse_product_html(html, asin, category, rank, page_url, local_images)
    return rec, parent_asin


def update_progress_and_report(cat_stats: list[dict[str, Any]], complete: bool = False) -> None:
    stats_by_cat: dict[str, dict[str, int]] = {}
    if OUTPUT_CSV.exists():
        with OUTPUT_CSV.open(encoding="utf-8-sig", newline="") as stream:
            for row in csv.DictReader(stream, delimiter=";"):
                cat = (row.get("categorie") or "").strip()
                st = (row.get("statut") or "").strip()
                if not cat:
                    continue
                bucket = stats_by_cat.setdefault(
                    cat, {"processed": 0, "ok": 0, "ignore": 0, "erreur": 0, "captcha": 0}
                )
                bucket["processed"] += 1
                if st == "ok":
                    bucket["ok"] += 1
                elif st == "ignore":
                    bucket["ignore"] += 1
                elif st == "captcha":
                    bucket["captcha"] += 1
                    bucket["erreur"] += 1
                else:
                    bucket["erreur"] += 1

    meta_by_cat = {st["code"]: st for st in cat_stats}
    lines = [
        "# Progression collecte Best Sellers (Mode, Sport, Fitness)",
        "",
        f"État : {'terminée' if complete else 'en cours'}. Destination : Madrid 28001. (Calculé directement depuis `fiches.csv`)",
        "",
        "| Ordre | Catégorie NOVAVOX | Sous-catégorie Amazon | Traités | Réussis (ok) | Ignorés | Erreurs | CAPTCHA | Remarque |",
        "|---:|---|---|---:|---:|---:|---:|---:|---|",
    ]
    for idx, cat in enumerate(CATEGORIES, start=1):
        code = cat["code"]
        b = stats_by_cat.get(code, {"processed": 0, "ok": 0, "ignore": 0, "erreur": 0, "captcha": 0})
        m = meta_by_cat.get(code, {})
        subcats = m.get("subcats") or ", ".join(cat["urls"])
        note = m.get("note", "")
        if not note and b["ok"] >= TARGET_PER_CATEGORY:
            note = "complète"
        lines.append(
            f"| {idx} | `{code}` | {subcats} | {b['processed']} | {b['ok']} | {b['ignore']} | {b['erreur']} | {b['captcha']} | {note} |"
        )
    lines.append("")
    if complete:
        lines.append("Mission terminée")
    PROGRESS_FILE.write_text("\n".join(lines), encoding="utf-8")

    if complete:
        rep = [
            "# Rapport final — Collecte Best Sellers Mode, Sport & Fitness",
            "",
            "| Ordre | Catégorie NOVAVOX | Description | Réussis (ok) | Ignorés | Erreurs | Statut |",
            "|---:|---|---|---:|---:|---:|---|",
        ]
        for idx, st in enumerate(cat_stats, start=1):
            status_txt = "ok" if st["ok"] > 0 else f"ignorée ({st.get('note', 'aucun produit valide')})"
            rep.append(
                f"| {idx} | `{st['code']}` | {st['label']} | {st['ok']} | {st['ignore']} | {st['erreur']} | {status_txt} |"
            )
        rep.append("")
        REPORT_FILE.write_text("\n".join(rep), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description="Collecte Amazon.es Best Sellers Mode, Sport & Fitness")
    parser.add_argument("--postal-code", default="28001")
    parser.add_argument("--headless", action="store_true")
    parser.add_argument("--only-category", default="", help="Optionnel: ne collecter qu'un code NOVAVOX")
    args = parser.parse_args()

    ensure_csv_schema()
    known_asins = read_all_known_asins()
    existing_counts = read_category_counts()
    cat_stats: list[dict[str, Any]] = []

    with OUTPUT_CSV.open("a", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=CSV_FIELDS, delimiter=";")
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=args.headless)
            context = browser.new_context(locale="es-ES", viewport={"width": 1365, "height": 900})
            page = context.new_page()
            try:
                page.goto("https://www.amazon.es/dp/B0FL7J1HCH", wait_until="domcontentloaded", timeout=45000)
                dismiss_cookie_banner(page)
                set_delivery_postal_code(page, args.postal_code)

                for cat in CATEGORIES:
                    code = cat["code"]
                    if args.only_category and code != args.only_category:
                        continue

                    prev = existing_counts.get(code, {"ok": 0, "ignore": 0, "erreur": 0})
                    ok_count = prev["ok"]
                    ign_count = prev["ignore"]
                    err_count = prev["erreur"]

                    if ok_count >= TARGET_PER_CATEGORY:
                        safe_print(f"=== {code}: déjà {ok_count}/{TARGET_PER_CATEGORY} ok, ignorée ===")
                        cat_stats.append({
                            "code": code, "label": cat["label"],
                            "ok": ok_count, "ignore": ign_count, "erreur": err_count,
                            "note": "déjà complète",
                        })
                        continue

                    safe_print(f"\n=== Catégorie {code} ({cat['label']}) — déjà {ok_count}/{TARGET_PER_CATEGORY} ===")
                    seen_parents: set[str] = set()
                    rank_counter = ok_count
                    total_processed = 0
                    captcha_count = 0
                    used_subcats: list[str] = []
                    qc_window: list[bool] = []

                    for sub_url in cat["urls"]:
                        if ok_count >= TARGET_PER_CATEGORY:
                            break
                        used_subcats.append(sub_url)
                        safe_print(f"  Classement : {sub_url}")
                        candidates = collect_bestseller_asins(page, sub_url)
                        safe_print(f"  {len(candidates)} ASIN trouvés sur les pages 1-2")

                        for asin, _preview in candidates:
                            if ok_count >= TARGET_PER_CATEGORY:
                                break
                            if asin in known_asins:
                                continue

                            rank_counter += 1
                            total_processed += 1
                            safe_print(f"  [{code} #{rank_counter} | ok={ok_count}/{TARGET_PER_CATEGORY}] {asin}")
                            rec, parent_asin = collect_one_product(page, asin, code, rank_counter, seen_parents)
                            known_asins.add(asin)

                            if rec["statut"] == "ok":
                                seen_parents.add(parent_asin)
                                ok_count += 1
                                qc_window.append(False)
                            elif rec["statut"] == "captcha":
                                captcha_count += 1
                                err_count += 1
                                qc_window.append(True)
                            elif rec["statut"] == "erreur":
                                err_count += 1
                                qc_window.append(True)
                            else:
                                ign_count += 1
                                qc_window.append(not bool(rec.get("prix", "").strip()))

                            writer.writerow({f: rec.get(f, "") for f in CSV_FIELDS})
                            stream.flush()

                            safe_print(f"    -> {rec['statut']} | {rec['titre'][:70]} | {rec['erreur']}")

                            if len(qc_window) == 25:
                                bad = sum(1 for x in qc_window if x)
                                if bad / 25 > 0.20:
                                    diag_msg = (
                                        f"# Arrêt contrôle qualité ({code})\n\n"
                                        f"Plus de 20% ({bad}/25) des fiches récentes sont en erreur ou sans prix.\n"
                                        f"Dernier ASIN : {asin} ({rec['statut']} - {rec['erreur']})\n"
                                    )
                                    (HERE / "debug" / "diagnostic.md").write_text(diag_msg, encoding="utf-8")
                                    raise RuntimeError(f"Contrôle qualité échoué: {bad}/25 erreurs/sans-prix")
                                qc_window.clear()

                            time.sleep(random.uniform(3.0, 7.0))
                            if total_processed % 50 == 0:
                                safe_print("  Pause de 2 minutes (50 fiches traitées)...")
                                time.sleep(120)

                    note = "" if ok_count >= TARGET_PER_CATEGORY else f"plafond atteint ({ok_count} valides)"
                    cat_stats.append({
                        "code": code, "label": cat["label"],
                        "subcats": ", ".join(used_subcats),
                        "processed": total_processed,
                        "ok": ok_count, "ignore": ign_count,
                        "erreur": err_count, "captcha": captcha_count,
                        "note": note,
                    })
                    update_progress_and_report(cat_stats, complete=False)

            finally:
                context.close()
                browser.close()

    update_progress_and_report(cat_stats, complete=True)
    safe_print(f"\nCollecte Best Sellers terminée. Rapport : {REPORT_FILE}")


if __name__ == "__main__":
    main()
