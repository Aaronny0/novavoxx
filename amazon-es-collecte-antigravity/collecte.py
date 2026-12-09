from __future__ import annotations

import argparse
import csv
import json
import random
import re
import sys
import time
from collections import Counter
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

from bs4 import BeautifulSoup
from playwright.sync_api import (
    Page,
    TimeoutError as PlaywrightTimeoutError,
    sync_playwright,
)

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
COPILOT_DIR = ROOT / "amazon-es-collecte"
SOURCE_CSV = COPILOT_DIR / "novavox_targets.csv"
COPILOT_OUTPUT_CSV = COPILOT_DIR / "fiches.csv"
SOURCE_START_INDEX = 600
SOURCE_END_INDEX = 1210
PLAN_FILE = ROOT / "plan.md"
OUTPUT_CSV = HERE / "fiches.csv"
HTML_DIR = HERE / "html"
IMAGE_DIR = HERE / "images"
PROGRESS_FILE = HERE / "progression.md"
REPORT_FILE = HERE / "rapport.md"
LOT_SIZE = 30
TARGETS_PER_CATEGORY = 10
SEARCH_CANDIDATES_PER_CATEGORY = 10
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
    "#inline-twister-row-size_name",
    "#inline-twister-row-color_name",
    "#inline-twister-row-style_name",
    "#inline-twister-row-pattern_name",
    "#variation_size_name",
    "#variation_color_name",
    "#variation_style_name",
    "#variation_pattern_name",
    "#variation_item_package_quantity",
    "#variation_material_name",
)


def json_cell(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")) if value else ""


def safe_print(message: str) -> None:
    encoding = sys.stdout.encoding or "utf-8"
    rendered = message.encode(encoding, errors="backslashreplace").decode(encoding)
    sys.stdout.write(rendered + "\n")
    sys.stdout.flush()


def source_rows() -> list[dict[str, str]]:
    if not SOURCE_CSV.exists():
        raise FileNotFoundError(
            f"{SOURCE_CSV} absent. Lance d'abord la découverte des recherches."
        )
    with SOURCE_CSV.open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream, delimiter=";"))
    return rows[SOURCE_START_INDEX:SOURCE_END_INDEX]


def plan_searches() -> list[tuple[str, str]]:
    pattern = re.compile(r"^\| `([^`]+)` \| (.+) \|$", re.MULTILINE)
    searches = pattern.findall(PLAN_FILE.read_text(encoding="utf-8"))
    if not searches:
        raise ValueError(f"Aucune recherche catégorie n'a été trouvée dans {PLAN_FILE}")
    return searches


def source_key(row: dict[str, str]) -> tuple[str, str]:
    return row.get("asin", ""), row.get("categorie", "")


def read_completed_products() -> set[tuple[str, str]]:
    if not OUTPUT_CSV.exists():
        return set()
    with OUTPUT_CSV.open(encoding="utf-8-sig", newline="") as stream:
        return {
            source_key(row)
            for row in csv.DictReader(stream, delimiter=";")
            if row.get("statut") == "ok"
        }


def read_copilot_asins() -> set[str]:
    if not COPILOT_OUTPUT_CSV.exists():
        return set()
    with COPILOT_OUTPUT_CSV.open(encoding="utf-8-sig", newline="") as stream:
        return {
            row.get("asin", "").strip()
            for row in csv.DictReader(stream, delimiter=";")
            if row.get("asin", "").strip()
        }


def empty_record(source: dict[str, str]) -> dict[str, str]:
    return {
        "asin": source.get("asin", ""),
        "categorie": source.get("categorie", ""),
        "rang": source.get("rang", ""),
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
        "url": source.get("url", ""),
        "statut": "erreur",
        "erreur": "",
        "source": source.get("source", ""),
    }


def select_text(soup: BeautifulSoup, selectors: str) -> str:
    for node in soup.select(selectors):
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
    app_title = soup.select_one("#btAsinTitle [title]")
    return (
        app_title.get("title", "").strip()
        if app_title
        else select_text(soup, "#mas-atf-product-title-revamp")
    )


def extract_price(soup: BeautifulSoup) -> tuple[str, str]:
    price = select_text(
        soup,
        "#corePrice_feature_div .a-price .a-offscreen, "
        "#corePriceDisplay_desktop_feature_div .a-price .a-offscreen, "
        "#apex_desktop .a-price .a-offscreen, "
        "#corePrice_feature_div .a-offscreen, "
        "#corePriceDisplay_desktop_feature_div .a-offscreen, "
        "#apex_desktop .apex-core-price-identifier .a-offscreen, "
        "#apex_desktop .apex-pricetopay-value .a-offscreen, "
        "#actualPriceValue, "
        "#priceblock_ourprice, #priceblock_dealprice",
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
    struck = select_text(
        soup,
        "#corePriceDisplay_desktop_feature_div .basisPrice .a-offscreen, "
        "#corePrice_feature_div .a-text-price .a-offscreen, "
        "#apex_desktop .basisPrice .a-offscreen, "
        "#apex_desktop .a-text-price .a-offscreen, "
        "#priceblock_listprice",
    )
    return price, struck


def extract_specifications(soup: BeautifulSoup) -> list[dict[str, str]]:
    specifications: list[dict[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for row in soup.select(
        "#productDetails_techSpec_section_1 tr, "
        "#productDetails_detailBullets_sections1 tr, "
        "#productDetails_db_sections tr, "
        "#detailBullets_feature_div li, "
        "#masTechnicalDetails-btf > div"
    ):
        heading = row.select_one("th, .a-text-bold")
        value = row.select_one("td")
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
    seen_labels: set[str] = set()
    for selector in VARIATION_SELECTORS:
        for group in soup.select(selector):
            title = group.select_one(
                ".dimension-label, label, .a-form-label, .a-row"
            )
            label = title.get_text(" ", strip=True) if title else group.get("id", "")
            selected_node = group.select_one(
                ".selection, [id^='inline-twister-expanded-dimension-text']"
            )
            selected_val = (
                selected_node.get_text(" ", strip=True) if selected_node else ""
            )
            options = select_texts(
                BeautifulSoup(str(group), "html.parser"),
                "span.swatch-title-text, li[data-asin] span.a-button-text, "
                "li[title], li[aria-label], option, .swatchAvailable, .swatchSelect",
            )
            text = group.get_text(" ", strip=True)
            if (label or text or options) and label not in seen_labels:
                seen_labels.add(label)
                entry: dict[str, Any] = {
                    "libelle": label,
                    "options": options,
                    "texte": text,
                }
                if selected_val:
                    entry["defaut"] = selected_val
                variations.append(entry)
    return variations


def extract_returns(soup: BeautifulSoup) -> list[str]:
    selectors = (
        "#RETURNS_POLICY",
        "#returnsInfoFeature_feature_div",
        "#returnPolicy_feature_div",
        "#creturns-policy-main-content",
        "[data-csa-c-content-id*='returns']",
    )
    return select_texts(soup, ", ".join(selectors))


def extract_merchant_info(soup: BeautifulSoup) -> tuple[str, str]:
    box = soup.select_one("#merchantInfoFeature_feature_div")
    if not box:
        return "", ""

    label = select_text(box, ".offer-display-feature-label").casefold()
    value = select_text(
        box,
        ".offer-display-feature-text-message, .odf-popover-overflow-wrap",
    )
    if not value:
        return "", ""

    has_seller = "vendedor" in label or "sold by" in label or "seller" in label
    has_fulfiller = (
        "remitente" in label
        or "ships from" in label
        or "fulfill" in label
        or "dispatch" in label
    )
    return (value if has_seller else "", value if has_fulfiller else "")


def extract_html_record(
    html: str,
    source: dict[str, str],
    local_images: list[str] | None = None,
) -> dict[str, str]:
    record = empty_record(source)
    soup = BeautifulSoup(html, "html.parser")
    title = extract_title(soup)

    record["titre"] = title
    record["prix"], record["prix_barre"] = extract_price(soup)
    rating = soup.select_one("#acrPopover")
    record["note"] = (
        (rating.get("aria-label", "").strip() if rating else "")
        or (rating.get_text(" ", strip=True) if rating else "")
        or select_text(soup, '[cel_widget_id="masrwDesktopAcr"] .a-icon-alt')
    )
    record["nb_avis"] = select_text(
        soup,
        "#acrCustomerReviewText, "
        '[cel_widget_id="masrwDesktopAcr"] a[href*="customer-reviews"]',
    )
    record["disponibilite"] = select_text(soup, "#availability")
    merchant_seller, merchant_fulfiller = extract_merchant_info(soup)
    record["vendeur"] = select_text(
        soup, "#sellerProfileTriggerId, #sellerProfileTriggerId a"
    ) or merchant_seller
    record["expediteur"] = (
        select_text(soup, "#fulfillerInfoFeature_feature_div")
        or merchant_fulfiller
    )
    for label in soup.select("#price-block ~ div .masrw-label"):
        label_text = label.get_text(" ", strip=True).casefold()
        value_node = label.find_next_sibling()
        value = value_node.get_text(" ", strip=True) if value_node else ""
        if "vendido por" in label_text and not record["vendeur"]:
            record["vendeur"] = value
        elif "enviado por" in label_text and not record["expediteur"]:
            record["expediteur"] = value
    record["etat"] = select_text(
        soup,
        "#condition, #conditionDescription, "
        "#desktop_buybox #conditionDescription",
    )

    bullets = select_texts(
        soup, "#feature-bullets li, #mas-product-feature li"
    )
    record["puces"] = json_cell(bullets)

    descriptions = select_texts(
        soup,
        "#productDescription, #bookDescription_feature_div, "
        "#aplus_feature_div, #dpx-product-description_feature_div, "
        "#mas-product-description",
    )
    record["description"] = "\n\n".join(descriptions)

    histogram = [
        {
            "libelle": node.get("aria-label", "").strip(),
            "texte": node.get_text(" ", strip=True),
        }
        for node in soup.select(
            '[data-hook="histogram-row"], #histogramTable a[aria-label]'
        )
    ]
    record["repartition_etoiles"] = json_cell(histogram)

    specifications = extract_specifications(soup)
    returns = extract_returns(soup)
    brand = select_text(soup, "#bylineInfo")
    if brand:
        specifications.append({"libelle": "Marque affichée", "valeur": brand})
    if returns:
        specifications.append(
            {"libelle": "Politique de retour affichée", "valeur": json_cell(returns)}
        )
    record["caracteristiques"] = json_cell(specifications)
    record["variantes"] = json_cell(extract_variations(soup))

    images = local_images or []
    if not images:
        images = [
            str(path.relative_to(HERE))
            for path in sorted(IMAGE_DIR.glob(f"{record['asin']}_*"))
        ]
    record["images_locales"] = json_cell(images)

    lowered = soup.get_text(" ", strip=True).lower()
    if any(marker in lowered for marker in CAPTCHA_MARKERS):
        record["statut"] = "captcha"
        record["erreur"] = "CAPTCHA détecté"
    elif title and excluded_product_reason(soup, title):
        record["statut"] = "ignore"
        record["erreur"] = excluded_product_reason(soup, title)
    elif title and not record["prix"]:
        record["statut"] = "ignore"
        record["erreur"] = "Exclu : aucun prix affiché sur la fiche"
    elif title:
        record["statut"] = "ok"
    else:
        record["statut"] = "erreur"
        record["erreur"] = "Titre absent après analyse du HTML sauvegardé"
    return record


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
        'button:has-text("Rechazar")',
        'a:has-text("Rechazar")',
        "#sp-cc-accept",
        "input[name='accept']",
    ):
        button = page.locator(selector).first
        if button.count() and button.is_visible():
            button.click(timeout=3000)
            page.wait_for_timeout(300)
            return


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
    for _ in range(12):
        height = page.evaluate("() => document.body.scrollHeight")
        page.evaluate("() => window.scrollTo(0, document.body.scrollHeight)")
        page.wait_for_timeout(350)
        current_height = page.evaluate("() => document.body.scrollHeight")
        if current_height == previous_height == height:
            stable += 1
            if stable >= 2:
                break
        else:
            stable = 0
        previous_height = current_height
    page.evaluate("() => window.scrollTo(0, 0)")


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
            page.wait_for_timeout(200)
            item.click(timeout=2500, force=True)
            page.wait_for_timeout(300)
        except PlaywrightTimeoutError:
            pass

        main = page.locator("#landingImage, #js-masrw-main-image").first
        hires = main.get_attribute("data-old-hires") or ""
        dynamic = main.get_attribute("data-a-dynamic-image") or ""
        add_candidate(hires)
        if dynamic:
            try:
                image_map = json.loads(dynamic)
            except json.JSONDecodeError:
                image_map = {}
            if image_map:
                best = max(
                    image_map.items(),
                    key=lambda item: item[1][0] * item[1][1],
                )[0]
                add_candidate(best)
        if thumb_url:
            full_url = upgrade_thumbnail_url(thumb_url)
            add_candidate(full_url)

        if page.locator("img.fullscreen").count():
            page.keyboard.press("Escape")
            page.wait_for_timeout(200)

    if not candidates:
        for url in page.locator('meta[property="og:image"]').evaluate_all(
            "els => els.map(el => el.content).filter(Boolean)"
        ):
            add_candidate(url)
    return candidates


def excluded_product_reason(soup: BeautifulSoup, title: str) -> str:
    lowered_title = title.casefold()
    if re.search(
        r"^(?:amazon\s+)?(?:kindle|echo(?:\s+(?:dot|show|pop|studio))?|"
        r"fire\s*tv|ring(?:\s+(?:video|battery|doorbell|intercom))?|"
        r"blink(?:\s+(?:mini|outdoor|indoor|video))?)\b",
        lowered_title,
    ):
        return "Exclu : produit Amazon Kindle/Echo/Fire TV/Ring/Blink"
    if re.search(
        r"\b(?:ebook|e-book|kindle edition|libro electr[oó]nico|"
        r"tarjeta regalo|gift card|aplicaci[oó]n digital|"
        r"appstore|suscripci[oó]n digital|contenido digital)\b",
        lowered_title,
    ):
        return "Exclu : produit numérique"
    return ""


def image_extension(data: bytes) -> str:
    if data.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    raise ValueError("Format image non reconnu (JPEG, PNG ou WebP attendu)")


def save_images(page: Page, asin: str, urls: list[str]) -> list[str]:
    IMAGE_DIR.mkdir(parents=True, exist_ok=True)
    saved: list[str] = []
    for url in urls:
        response = page.request.get(url, timeout=15000)
        if not response.ok:
            raise RuntimeError(f"Téléchargement image HTTP {response.status}: {url}")
        data = response.body()
        extension = image_extension(data)
        destination = IMAGE_DIR / f"{asin}_{len(saved) + 1}{extension}"
        destination.write_bytes(data)
        saved.append(str(destination.relative_to(HERE)))
    return saved


def save_html(asin: str, html: str) -> None:
    HTML_DIR.mkdir(parents=True, exist_ok=True)
    (HTML_DIR / f"{asin}.html").write_text(html, encoding="utf-8")


def collect_one(page: Page, source: dict[str, str]) -> dict[str, str]:
    record = empty_record(source)
    asin = source.get("asin", "")
    page_url = source.get("url") or f"https://www.amazon.es/dp/{asin}"
    title = (
        page.locator(TITLE_SELECTOR)
        .filter(has_text=re.compile(r"\S"))
        .first
    )
    for attempt in range(2):
        response = page.goto(page_url, wait_until="domcontentloaded", timeout=45000)
        dismiss_cookie_banner(page)
        handle_continue_shopping(page, page_url)
        page.wait_for_timeout(700)

        if is_captcha(page):
            if attempt == 0:
                time.sleep(60)
                continue
            save_html(asin, page.content())
            record["statut"] = "captcha"
            record["erreur"] = "CAPTCHA détecté"
            return record
        if response and response.status >= 400:
            save_html(asin, page.content())
            record["erreur"] = f"HTTP {response.status}"
            return record

        try:
            title.wait_for(state="visible", timeout=25000)
            if extract_title(BeautifulSoup(page.content(), "html.parser")):
                break
        except PlaywrightTimeoutError:
            if extract_title(BeautifulSoup(page.content(), "html.parser")):
                break
        if attempt == 0:
            time.sleep(60)
        else:
            save_html(asin, page.content())
            record["erreur"] = "Titre absent après une nouvelle tentative de chargement"
            return record

    hydrate_page(page)
    html = page.content()
    save_html(asin, html)
    soup = BeautifulSoup(html, "html.parser")
    record = extract_html_record(html, source)
    reason = excluded_product_reason(soup, record["titre"])
    if reason:
        record["statut"] = "ignore"
        record["erreur"] = reason
        return record
    if not record["prix"]:
        record["statut"] = "ignore"
        record["erreur"] = "Exclu : aucun prix affiché sur la fiche"
        return record

    image_urls = extract_gallery_urls(page)
    local_images = save_images(page, asin, image_urls)
    record = extract_html_record(html, source, local_images)
    if record["statut"] == "ok" and not local_images:
        record["statut"] = "erreur"
        record["erreur"] = "Aucune image de galerie téléchargée"
    return record


def append_record(stream: Any, writer: csv.DictWriter, record: dict[str, str]) -> None:
    writer.writerow({field: record.get(field, "") for field in CSV_FIELDS})
    stream.flush()


def remove_records_for_products(products: set[tuple[str, str]]) -> None:
    if not OUTPUT_CSV.exists() or not products:
        return

    with OUTPUT_CSV.open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream, delimiter=";"))
    retained = [row for row in rows if source_key(row) not in products]

    with OUTPUT_CSV.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=CSV_FIELDS, delimiter=";")
        writer.writeheader()
        writer.writerows(retained)
        stream.flush()


def latest_records() -> dict[tuple[str, str], dict[str, str]]:
    if not OUTPUT_CSV.exists():
        return {}
    with OUTPUT_CSV.open(encoding="utf-8-sig", newline="") as stream:
        return {
            source_key(row): row
            for row in csv.DictReader(stream, delimiter=";")
            if row.get("asin", "")
        }


def update_progression(complete: bool = False) -> None:
    sources = source_rows()
    records = latest_records()
    lines = [
        "# Progression de la collecte",
        "",
        f"État : {'terminée' if complete else 'en cours'}. "
        f"Source Amazon.es : {len(sources)} ASIN distincts. "
        "Destination : Madrid 28001.",
        "",
        "| Lot | Catégories (ordre source) | ASIN traités | Réussis | CAPTCHA | Erreurs | Ignorés |",
        "|---:|---|---:|---:|---:|---:|---:|",
    ]

    for batch_start in range(0, len(sources), LOT_SIZE):
        batch = sources[batch_start : batch_start + LOT_SIZE]
        batch_records = [
            records[source_key(source)]
            for source in batch
            if source_key(source) in records
        ]
        if not batch_records:
            continue
        categories = list(dict.fromkeys(row.get("categorie", "") for row in batch))
        category_text = ", ".join(category for category in categories if category)
        statuses = [row.get("statut", "") for row in batch_records]
        lines.append(
            f"| {batch_start // LOT_SIZE + 1} | {category_text} | "
            f"{len(batch_records)} | {statuses.count('ok')} | "
            f"{statuses.count('captcha')} | {statuses.count('erreur')} | "
            f"{statuses.count('ignore')} |"
        )

    lines.extend(
        [
            "",
            "Les lots suivent l'ordre des catégories et des rangs de la source ; "
            "un lot de 30 peut traverser une frontière de catégorie.",
            "`rapport.md` sera créé à la fin de la collecte complète.",
            "",
        ]
    )
    PROGRESS_FILE.write_text("\n".join(lines), encoding="utf-8")


def generate_final_report() -> None:
    sources = source_rows()
    records = latest_records()
    source_by_key = {source_key(row): row for row in sources}
    ordered_records = [
        records[key]
        for key in source_by_key
        if key in records
    ]
    statuses = Counter(row.get("statut", "") for row in ordered_records)
    failures = statuses.get("captcha", 0) + statuses.get("erreur", 0)
    failure_rate = (
        f"{failures / len(ordered_records) * 100:.1f}%"
        if ordered_records
        else "n/a"
    )

    lines = [
        "# Rapport final de collecte",
        "",
        f"- Inventaire source : {len(sources)} ASIN distincts.",
        f"- ASIN avec une ligne : {len(ordered_records)}.",
        f"- Destination de référence : Amazon.es, Madrid 28001.",
        f"- Taux d'échec (CAPTCHA ou erreur parmi les lignes) : {failure_rate}.",
        "",
        "## Couverture par catégorie",
        "",
        "| Catégorie | ASIN source | Traités | Réussis | CAPTCHA | Erreurs | Ignorés |",
        "|---|---:|---:|---:|---:|---:|---:|",
    ]

    category_sources: dict[str, list[tuple[str, str]]] = {}
    for source in sources:
        category_sources.setdefault(source.get("categorie", ""), []).append(
            source_key(source)
        )
    for category, asins in category_sources.items():
        category_records = [records[key] for key in asins if key in records]
        category_statuses = [row.get("statut", "") for row in category_records]
        lines.append(
            f"| {category} | {len(asins)} | {len(category_records)} | "
            f"{category_statuses.count('ok')} | "
            f"{category_statuses.count('captcha')} | "
            f"{category_statuses.count('erreur')} | "
            f"{category_statuses.count('ignore')} |"
        )

    data_fields = [
        field
        for field in CSV_FIELDS
        if field not in {"asin", "categorie", "rang", "url", "statut", "erreur"}
    ]
    empty_counts = {
        field: sum(not row.get(field, "") for row in ordered_records)
        for field in data_fields
    }
    lines.extend(
        [
            "",
            "## Champs les plus souvent vides",
            "",
            "| Champ | Vides |",
            "|---|---:|",
        ]
    )
    for field, count in sorted(
        empty_counts.items(), key=lambda item: (-item[1], item[0])
    ):
        lines.append(f"| {field} | {count} |")

    retries = [
        row for row in ordered_records if row.get("statut", "") != "ok"
    ]
    lines.extend(["", "## ASIN à reprendre", ""])
    if retries:
        lines.extend(
            f"- `{row.get('asin', '')}` — {row.get('statut', '')}: "
            f"{row.get('erreur', '')}"
            for row in retries
        )
    else:
        lines.append("Aucun.")
    lines.append("")
    REPORT_FILE.write_text("\n".join(lines), encoding="utf-8")


def discover_novavox_targets(
    headless: bool,
    postal_code: str,
) -> None:
    if SOURCE_CSV.exists():
        raise FileExistsError(
            f"{SOURCE_CSV} existe déjà ; il ne sera pas remplacé automatiquement."
        )

    searches = plan_searches()
    existing_asins = {
        row.get("asin", "")
        for row in latest_records().values()
        if row.get("asin", "")
    }
    discovered: list[dict[str, str]] = []
    seen_asins = set(existing_asins)
    consecutive_captchas = 0

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=headless)
        context = browser.new_context(
            locale="es-ES",
            viewport={"width": 1365, "height": 900},
        )
        page = context.new_page()
        try:
            page.goto(
                "https://www.amazon.es/dp/B0FZLLFFH5",
                wait_until="domcontentloaded",
                timeout=45000,
            )
            dismiss_cookie_banner(page)
            set_delivery_postal_code(page, postal_code)

            for index, (category, query) in enumerate(searches, start=1):
                search_url = "https://www.amazon.es/s?" + urlencode({"k": query})
                safe_print(f"Recherche {index}/{len(searches)} [{category}] : {query}")
                response = page.goto(
                    search_url,
                    wait_until="domcontentloaded",
                    timeout=45000,
                )
                dismiss_cookie_banner(page)
                page.wait_for_timeout(700)

                if is_captcha(page):
                    consecutive_captchas += 1
                    safe_print(f"    CAPTCHA sur la recherche [{category}]")
                    time.sleep(60)
                    if consecutive_captchas >= 3:
                        raise RuntimeError(
                            "Trois CAPTCHA consécutifs pendant la découverte ; "
                            "arrêt sans contourner le CAPTCHA."
                        )
                    continue
                if response and response.status >= 400:
                    safe_print(
                        f"    Recherche ignorée : HTTP {response.status}"
                    )
                    consecutive_captchas = 0
                    continue

                consecutive_captchas = 0
                cards = page.locator(
                    'div[data-component-type="s-search-result"][data-asin]'
                ).evaluate_all(
                    """elements => elements.map(element => ({
                        asin: element.getAttribute('data-asin') || '',
                        title: element.querySelector('h2')?.innerText?.trim() || '',
                        price: element.querySelector('.a-price .a-offscreen')
                            ?.innerText?.trim() || ''
                    }))"""
                )
                added = 0
                for card in cards:
                    asin = card.get("asin", "").strip()
                    title = card.get("title", "").strip()
                    price = card.get("price", "").strip()
                    lowered = title.casefold()
                    if (
                        not asin
                        or not title
                        or not price
                        or asin in seen_asins
                        or excluded_product_reason(BeautifulSoup("", "html.parser"), title)
                    ):
                        continue
                    if re.search(
                        r"\b(?:ebook|e-book|kindle edition|libro electr[oó]nico|"
                        r"tarjeta regalo|gift card|aplicaci[oó]n digital|appstore|"
                        r"suscripci[oó]n digital|contenido digital)\b",
                        lowered,
                    ):
                        continue

                    discovered.append(
                        {
                            "asin": asin,
                            "categorie": category,
                            "rang": str(added + 1),
                            "produit": title,
                            "url": f"https://www.amazon.es/dp/{asin}",
                            "recherche": query,
                        }
                    )
                    seen_asins.add(asin)
                    added += 1
                    if added >= SEARCH_CANDIDATES_PER_CATEGORY:
                        break

                safe_print(f"    Candidats avec prix trouvés : {added}")
                if index < len(searches):
                    time.sleep(random.uniform(1.5, 3.5))
                    if index % 20 == 0:
                        time.sleep(20)
        finally:
            context.close()
            browser.close()

    SOURCE_CSV.parent.mkdir(parents=True, exist_ok=True)
    with SOURCE_CSV.open("w", encoding="utf-8-sig", newline="") as stream:
        fields = ["asin", "categorie", "rang", "produit", "url", "recherche"]
        writer = csv.DictWriter(stream, fieldnames=fields, delimiter=";")
        writer.writeheader()
        writer.writerows(discovered)
        stream.flush()
    by_category = Counter(row["categorie"] for row in discovered)
    safe_print(
        f"Découverte terminée : {len(discovered)} candidats pour "
        f"{len(by_category)}/{len(searches)} codes. Fichier : {SOURCE_CSV}"
    )


def collect_lot(
    start: int,
    limit: int,
    headless: bool,
    postal_code: str,
    refresh: bool,
) -> None:
    sources = source_rows()
    selected = sources[start : start + limit]
    if not selected:
        raise ValueError(f"Aucun ASIN disponible à l'index {start}")

    if refresh:
        remove_records_for_products({source_key(source) for source in selected})
    completed = read_completed_products()
    copilot_asins = read_copilot_asins()

    OUTPUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    needs_header = not OUTPUT_CSV.exists() or OUTPUT_CSV.stat().st_size == 0
    consecutive_captchas = 0

    encoding = "utf-8-sig" if needs_header else "utf-8"
    with OUTPUT_CSV.open("a", encoding=encoding, newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=CSV_FIELDS, delimiter=";")
        if needs_header:
            writer.writeheader()
            stream.flush()

        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=headless)
            context = browser.new_context(
                locale="es-ES",
                viewport={"width": 1365, "height": 900},
            )
            page = context.new_page()
            try:
                pending = [
                    source
                    for source in selected
                    if source_key(source) not in completed
                    and source.get("asin", "").strip() not in copilot_asins
                ]
                if pending:
                    page.goto(
                        pending[0].get("url")
                        or f"https://www.amazon.es/dp/{pending[0].get('asin', '')}",
                        wait_until="domcontentloaded",
                        timeout=45000,
                    )
                    dismiss_cookie_banner(page)
                    set_delivery_postal_code(page, postal_code)

                for position, source in enumerate(selected, start=1):
                    asin = source.get("asin", "").strip()
                    if asin in copilot_asins:
                        safe_print(
                            f"[{position}/{len(selected)}] "
                            f"{asin}: déjà présent dans amazon-es-collecte/fiches.csv, ignoré"
                        )
                        continue
                    if source_key(source) in completed:
                        safe_print(
                            f"[{position}/{len(selected)}] "
                            f"{asin}: déjà statut=ok, ignoré"
                        )
                        continue
                    safe_print(f"[{position}/{len(selected)}] {asin}: collecte")
                    try:
                        record = collect_one(page, source)
                    except Exception as error:
                        record = empty_record(source)
                        record["erreur"] = f"{type(error).__name__}: {error}"
                        try:
                            save_html(asin, page.content())
                        except Exception as save_error:
                            record["erreur"] += (
                                f"; HTML non sauvegardé: {type(save_error).__name__}: "
                                f"{save_error}"
                            )
                    append_record(stream, writer, record)
                    safe_print(
                        f"    -> {record['statut']} | "
                        f"{record['titre'][:90]} | {record['erreur']}"
                    )

                    if record["statut"] == "captcha":
                        consecutive_captchas += 1
                        time.sleep(60)
                        if consecutive_captchas >= 3:
                            safe_print("Trois CAPTCHA consécutifs : arrêt du lot.")
                            for skipped_source in selected[position:]:
                                skipped = empty_record(skipped_source)
                                skipped["statut"] = "ignore"
                                skipped["erreur"] = (
                                    "Lot arrêté après trois CAPTCHA consécutifs"
                                )
                                append_record(stream, writer, skipped)
                            break
                    else:
                        consecutive_captchas = 0

                    if position < len(selected):
                        time.sleep(random.uniform(3.0, 7.0))
                        if position % 50 == 0:
                            time.sleep(120)
            finally:
                context.close()
                browser.close()
    update_progression()


def collect_all_remaining(
    start: int,
    headless: bool,
    postal_code: str,
) -> None:
    total = len(source_rows())
    for batch_start in range(start, total, LOT_SIZE):
        batch_limit = min(LOT_SIZE, total - batch_start)
        attempt = 0
        while True:
            try:
                collect_lot(
                    batch_start,
                    batch_limit,
                    headless,
                    postal_code,
                    refresh=False,
                )
                break
            except Exception as error:
                attempt += 1
                safe_print(
                    f"Lot {batch_start // LOT_SIZE + 1} : "
                    f"{type(error).__name__}: {error}"
                )
                if attempt >= 3:
                    raise
                safe_print("Nouvel essai du lot dans 60 secondes.")
                time.sleep(60)

    replay_html()
    generate_final_report()
    update_progression(complete=True)


def replay_html() -> None:
    existing_rows: list[dict[str, str]] = []
    if OUTPUT_CSV.exists():
        with OUTPUT_CSV.open(encoding="utf-8-sig", newline="") as stream:
            existing_rows = list(csv.DictReader(stream, delimiter=";"))
    existing_by_key = {source_key(row): row for row in existing_rows}

    sources = source_rows()
    target_keys = {source_key(source) for source in sources}
    output = [
        row for row in existing_rows if source_key(row) not in target_keys
    ]
    for source in sources:
        key = source_key(source)
        asin = source.get("asin", "")
        saved_html = HTML_DIR / f"{asin}.html"
        if not saved_html.exists():
            if key in existing_by_key:
                output.append(existing_by_key[key])
            continue
        html = saved_html.read_text(encoding="utf-8")
        images = [
            str(path.relative_to(HERE))
            for path in sorted(IMAGE_DIR.glob(f"{asin}_*"))
        ]
        output.append(extract_html_record(html, source, images))

    with OUTPUT_CSV.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=CSV_FIELDS, delimiter=";")
        writer.writeheader()
        writer.writerows(output)
        stream.flush()
    safe_print(f"Rejeu terminé : {len(output)} lignes dans {OUTPUT_CSV}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Collecte séquentielle Amazon.es et rejeu du HTML sauvegardé."
    )
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument(
        "--discover",
        action="store_true",
        help="Découvrir les produits dans les recherches NOVAVOX validées",
    )
    mode.add_argument("--collect", action="store_true", help="Collecter un lot")
    mode.add_argument(
        "--all-remaining",
        action="store_true",
        help="Collecter tous les lots restants et produire le rapport final",
    )
    mode.add_argument("--replay", action="store_true", help="Rejouer les HTML locaux")
    parser.add_argument("--start", type=int, default=0, help="Index initial, base zéro")
    parser.add_argument("--limit", type=int, default=30, help="Nombre maximal d'ASIN")
    parser.add_argument(
        "--headless",
        action="store_true",
        help="Lancer Chromium sans interface graphique",
    )
    parser.add_argument(
        "--postal-code",
        default="28001",
        help="Code postal de destination en Espagne (défaut : 28001, Madrid)",
    )
    parser.add_argument(
        "--refresh",
        action="store_true",
        help="Retraiter les ASIN de ce lot et remplacer leurs lignes existantes",
    )
    args = parser.parse_args()

    if args.discover:
        discover_novavox_targets(args.headless, args.postal_code)
    elif args.replay:
        replay_html()
    elif args.all_remaining:
        collect_all_remaining(
            args.start,
            args.headless,
            args.postal_code,
        )
    else:
        collect_lot(
            args.start,
            args.limit,
            args.headless,
            args.postal_code,
            args.refresh,
        )


if __name__ == "__main__":
    main()
