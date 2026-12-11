from __future__ import annotations

import argparse
import csv
import json
import os
import random
import re
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

from bs4 import BeautifulSoup
from playwright.sync_api import Page, sync_playwright

import bestseller_collect as common
import collecte as existing

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DEFAULT_CONFIG = HERE / "config_bs_agent3.json"
CAPTCHA_MARKERS = (
    "captcha",
    "robot check",
    "validatecaptcha",
    "sorry, we just need to make sure you're not a robot",
    "introduce los caracteres",
)


class CollectionStop(RuntimeError):
    pass


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def safe_print(message: str) -> None:
    encoding = sys.stdout.encoding or "utf-8"
    sys.stdout.write(message.encode(encoding, errors="backslashreplace").decode(encoding) + "\n")
    sys.stdout.flush()


def load_config(path: Path) -> dict[str, Any]:
    config = json.loads(path.read_text(encoding="utf-8"))
    config["_path"] = str(path.resolve())
    return config


def resolve_path(config: dict[str, Any], key: str) -> Path:
    value = Path(config[key])
    return value if value.is_absolute() else (HERE / value).resolve()


def load_agent1_state() -> bool:
    candidates = [
        HERE / "etat_bs_agent1.json",
        HERE / "avancement_bs_agent1.json",
        HERE / "avancement_agent1.json",
        HERE / "progression_agent1.json",
    ]
    config_path = HERE / "config_bs_agent1.json"
    if config_path.exists():
        try:
            agent_config = json.loads(config_path.read_text(encoding="utf-8"))
            for key in ("state_json", "state_file", "state_path"):
                if agent_config.get(key):
                    state_path = Path(agent_config[key])
                    candidates.append(
                        state_path if state_path.is_absolute() else (HERE / state_path).resolve()
                    )
        except (OSError, json.JSONDecodeError):
            pass

    captcha_states = {
        "captcha",
        "captcha_pause",
        "captcha_pause_15m",
        "bloquee_captcha",
        "blocked_captcha",
        "captcha_bloque",
    }
    for path in candidates:
        if not path.exists():
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        text = json.dumps(data, ensure_ascii=False).casefold()
        state = str(data.get("status", data.get("state", ""))).casefold()
        if state in captcha_states or (
            "captcha" in text
            and any(marker in text for marker in ("pause", "bloque", "blocked", "waiting"))
        ):
            return True
    return False


def read_known_asins(config: dict[str, Any]) -> tuple[set[str], dict[str, int]]:
    known: set[str] = set()
    source_rows: dict[str, int] = {}
    known_file = resolve_path(config, "known_asins_file")
    if known_file.exists():
        with known_file.open(encoding="utf-8-sig") as stream:
            for line in stream:
                asin = line.strip().upper()
                if re.fullmatch(r"[A-Z0-9]{10}", asin):
                    known.add(asin)

    output = resolve_path(config, "output_csv")
    for csv_path in sorted(HERE.glob("fiches*.csv")):
        try:
            with csv_path.open(encoding="utf-8-sig", newline="") as stream:
                rows = list(csv.DictReader(stream, delimiter=";"))
        except (OSError, csv.Error, UnicodeError) as error:
            safe_print(f"CSV illisible ignoré ({csv_path.name}): {error}")
            continue
        source_rows[csv_path.name] = len(rows)
        for row in rows:
            asin = (row.get("asin") or "").strip().upper()
            if re.fullmatch(r"[A-Z0-9]{10}", asin):
                known.add(asin)
    return known, source_rows


def read_output_rows(output: Path) -> list[dict[str, str]]:
    if not output.exists():
        return []
    with output.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream, delimiter=";"))


def ensure_output(output: Path) -> None:
    if output.exists():
        return
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x", encoding="utf-8-sig", newline="") as stream:
        csv.DictWriter(
            stream,
            fieldnames=[*existing.CSV_FIELDS, "source"],
            delimiter=";",
        ).writeheader()


def append_record(output: Path, record: dict[str, str]) -> None:
    with output.open("a", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(
            stream,
            fieldnames=[*existing.CSV_FIELDS, "source"],
            delimiter=";",
            extrasaction="ignore",
        )
        writer.writerow(record)
        stream.flush()
        os.fsync(stream.fileno())


def save_state(path: Path, state: dict[str, Any]) -> None:
    state["updated_at"] = now()
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as stream:
        json.dump(state, stream, ensure_ascii=False, indent=2)
        stream.write("\n")
        stream.flush()
        os.fsync(stream.fileno())


def restore_state(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {"agent": 3, "status": "pending", "active_category": None, "categories": {}}
    try:
        state = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        state = {"agent": 3, "status": "pending", "active_category": None, "categories": {}}
    state.setdefault("categories", {})
    return state


def is_captcha(page: Page) -> bool:
    title = (page.title() or "").casefold()
    url = page.url.casefold()
    try:
        body = page.locator("body").inner_text(timeout=3000).casefold()
    except Exception:
        body = ""
    return any(marker in title or marker in url or marker in body for marker in CAPTCHA_MARKERS)


def recover_captcha(page: Page, url: str, state: dict[str, Any], state_path: Path) -> None:
    if not is_captcha(page):
        return
    if load_agent1_state():
        state["status"] = "stopped_simultaneous_captcha"
        state["stop_reason"] = "Agent 1 est aussi bloqué par un CAPTCHA; cadence arrêtée."
        save_state(state_path, state)
        raise CollectionStop(state["stop_reason"])

    state["status"] = "captcha_pause"
    state["captcha_pause_started_at"] = now()
    state["stop_reason"] = ""
    save_state(state_path, state)
    pause_minutes = 15
    safe_print("CAPTCHA détecté: pause de 15 minutes, sans contournement.")
    time.sleep(pause_minutes * 60)

    if load_agent1_state():
        state["status"] = "stopped_simultaneous_captcha"
        state["stop_reason"] = "Agent 1 est aussi bloqué par un CAPTCHA après la pause."
        save_state(state_path, state)
        raise CollectionStop(state["stop_reason"])

    page.goto(url, wait_until="domcontentloaded", timeout=45000)
    if is_captcha(page):
        state["status"] = "stopped_captcha_persists"
        state["stop_reason"] = "CAPTCHA toujours présent après la pause de 15 minutes."
        save_state(state_path, state)
        raise CollectionStop(state["stop_reason"])
    state["status"] = "en_cours"
    state["captcha_pause_started_at"] = None
    save_state(state_path, state)


def amazon_search_url(
    query: str,
    page_number: int,
    sort: str = "",
    price_floor_eur: int | None = None,
) -> str:
    params: dict[str, str] = {"k": query}
    if sort:
        params["s"] = sort
    params["page"] = str(page_number)
    if price_floor_eur is not None:
        params["p_36"] = f"{price_floor_eur * 100}-"
    return f"https://www.amazon.es/s?{urlencode(params)}"


def get_candidates(page: Page, query: str, source: str, page_number: int,
                   state: dict[str, Any], state_path: Path,
                   price_floor_eur: int | None = None) -> list[dict[str, Any]]:
    sort = {
        "bestseller": "popularity-rank",
        "novedades": "date-desc-rank",
        "plan": "",
    }[source]
    url = amazon_search_url(query, page_number, sort, price_floor_eur)
    response = page.goto(url, wait_until="domcontentloaded", timeout=45000)
    existing.dismiss_cookie_banner(page)
    page.wait_for_timeout(700)
    recover_captcha(page, url, state, state_path)
    if response and response.status >= 400:
        raise RuntimeError(f"HTTP {response.status} sur {source} page {page_number}")

    cards = page.locator('[data-component-type="s-search-result"][data-asin]').evaluate_all(
        """elements => elements.map((element, index) => ({
            asin: (element.getAttribute('data-asin') || '').toUpperCase(),
            title: element.querySelector('h2')?.innerText.trim() || '',
            url: element.querySelector('h2 a')?.href || '',
            rank: index + 1
        }))"""
    )
    return [
        card for card in cards
        if re.fullmatch(r"[A-Z0-9]{10}", card["asin"]) and card["title"]
    ]


def parse_euro_price(value: str) -> float | None:
    text = re.sub(r"[^\d,.]", "", value)
    if not text:
        return None
    if "," in text and "." in text:
        decimal = "," if text.rfind(",") > text.rfind(".") else "."
        thousands = "." if decimal == "," else ","
        text = text.replace(thousands, "").replace(decimal, ".")
    elif "," in text:
        text = text.replace(".", "").replace(",", ".")
    elif "." in text and len(text.rsplit(".", 1)[-1]) == 3:
        text = text.replace(".", "")
    try:
        return float(text)
    except ValueError:
        return None


def confirm_delivery_once(page: Page, postal_code: str) -> None:
    page.wait_for_timeout(random.randint(3000, 5000))
    existing.dismiss_cookie_banner(page)
    page.wait_for_timeout(300)
    delivery = page.locator("#nav-global-location-popover-link")
    if not delivery.count():
        raise RuntimeError("Le contrôle d’adresse Amazon.es est absent.")
    if postal_code in delivery.inner_text(timeout=3000):
        safe_print(f"Destination déjà confirmée: {postal_code}; aucun clic.")
        return
    existing.set_delivery_postal_code(page, postal_code)
    label = delivery.inner_text(timeout=3000)
    if postal_code not in label:
        raise RuntimeError(f"Amazon.es n’a pas confirmé le code postal {postal_code}.")
    safe_print(f"Destination confirmée: {postal_code}.")


def product_is_complete(record: dict[str, str], brand: str,
                        specifications: list[dict[str, str]]) -> tuple[bool, str]:
    if not record.get("titre"):
        return False, "titre absent"
    if not record.get("prix"):
        return False, "prix absent"
    if not brand:
        return False, "marque absente"
    try:
        bullets = json.loads(record.get("puces") or "[]")
    except json.JSONDecodeError:
        bullets = []
    if not bullets:
        return False, "points clés absents"
    technical = [
        item for item in specifications
        if item.get("valeur")
        and not re.fullmatch(r"(?:brand|marca|marque affichée)", item.get("libelle", ""), re.I)
    ]
    if not technical:
        return False, "fiche technique absente"
    return True, ""


def download_images(page: Page, asin: str, image_urls: list[str], image_root: Path) -> list[str]:
    destination = image_root / asin
    if destination.exists():
        raise FileExistsError(f"Dossier images déjà présent pour {asin}; aucun écrasement.")
    destination.mkdir(parents=True, exist_ok=False)
    saved: list[str] = []
    try:
        for image_url in image_urls:
            response = page.request.get(image_url, timeout=20000)
            if not response.ok:
                raise RuntimeError(f"Image HTTP {response.status}")
            data = response.body()
            extension = existing.image_extension(data)
            image_path = destination / f"{len(saved) + 1}{extension}"
            image_path.write_bytes(data)
            saved.append(str(image_path.relative_to(HERE)))
        return saved
    except Exception:
        for file in destination.iterdir():
            file.unlink(missing_ok=True)
        destination.rmdir()
        raise


def collect_product(page: Page, candidate: dict[str, Any], category: str,
                    source: str, page_number: int, html_root: Path,
                    image_root: Path, state: dict[str, Any],
                    state_path: Path,
                    price_priority_eur: int | None = None) -> tuple[dict[str, str] | None, str]:
    asin = candidate["asin"]
    product_url = f"https://www.amazon.es/dp/{asin}"
    if (html_root / f"{asin}.html").exists() or (image_root / asin).exists():
        return None, "fichiers produit déjà présents"

    response = page.goto(product_url, wait_until="domcontentloaded", timeout=45000)
    existing.dismiss_cookie_banner(page)
    page.wait_for_timeout(800)
    recover_captcha(page, product_url, state, state_path)
    if response and response.status >= 400:
        return None, f"HTTP {response.status}"

    existing.hydrate_page(page)
    raw_html = page.content()
    soup = BeautifulSoup(raw_html, "html.parser")
    source_record = {
        "asin": asin,
        "categorie": category,
        "rang": str((page_number - 1) * 50 + candidate["rank"]),
        "url": product_url,
    }
    record = existing.extract_html_record(raw_html, source_record)
    record["source"] = f"{source}_page_{page_number}"
    record["note"] = ""
    record["nb_avis"] = ""
    record["repartition_etoiles"] = ""
    specifications = common.product_specifications(soup)
    record["caracteristiques"] = json.dumps(
        specifications, ensure_ascii=False, separators=(",", ":")
    )
    brand = common.page_text(soup, "#bylineInfo")
    if not brand:
        brand_row = next(
            (item for item in specifications if item.get("libelle", "").casefold() in {"marca", "brand"}),
            None,
        )
        brand = brand_row.get("valeur", "") if brand_row else ""

    reason = common.amazon_device_reason(record.get("titre", ""))
    if reason:
        return None, reason
    if not common.product_is_relevant(category, record.get("titre", ""), record.get("caracteristiques", "")):
        return None, "produit hors sujet"
    complete, incomplete_reason = product_is_complete(record, brand, specifications)
    if not complete:
        return None, incomplete_reason
    if price_priority_eur is not None:
        amount = parse_euro_price(record.get("prix", ""))
        if amount is None or amount < price_priority_eur:
            return None, "prix inférieur au seuil préférentiel; repli à prix libre"
    availability = common.page_text(soup, "#availability")
    if common.is_out_of_stock(availability):
        return None, "rupture de stock"
    if not record.get("prix"):
        return None, "prix absent"

    image_urls = existing.extract_gallery_urls(page)
    if not image_urls:
        return None, "aucune photo grand format"
    local_images = download_images(page, asin, image_urls, image_root)
    record["images_locales"] = json.dumps(local_images, ensure_ascii=False, separators=(",", ":"))
    record["statut"] = "ok"
    record["erreur"] = ""

    html_root.mkdir(parents=True, exist_ok=True)
    html_path = html_root / f"{asin}.html"
    if html_path.exists():
        for file in (image_root / asin).iterdir():
            file.unlink(missing_ok=True)
        (image_root / asin).rmdir()
        return None, "HTML déjà présent; aucun écrasement"
    html_path.write_text(common.scrub_reviews(raw_html), encoding="utf-8")
    return record, ""


def update_category_state(state: dict[str, Any], category: str, **values: Any) -> None:
    category_state = state.setdefault("categories", {}).setdefault(category, {})
    category_state.update(values)
    category_state["updated_at"] = now()


def category_existing_count(rows: list[dict[str, str]], category: str) -> int:
    return sum(1 for row in rows if row.get("categorie") == category and row.get("statut") == "ok")


def collect_categories(config: dict[str, Any], selected: list[str] | None) -> int:
    output = resolve_path(config, "output_csv")
    state_path = resolve_path(config, "state_json")
    known_file = resolve_path(config, "known_asins_file")
    html_root = resolve_path(config, "html_dir")
    image_root = resolve_path(config, "image_dir")
    ensure_output(output)
    state = restore_state(state_path)
    output_rows = read_output_rows(output)
    categories = config["categories"]
    if selected:
        requested = set(selected)
        unknown = requested - {item["code"] for item in categories}
        if unknown:
            raise ValueError(f"Catégories absentes de la configuration: {', '.join(sorted(unknown))}")
        categories = [item for item in categories if item["code"] in requested]

    state["status"] = "en_cours"
    state["stop_reason"] = ""
    save_state(state_path, state)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="msedge", headless=False)
        context = browser.new_context(locale="es-ES", viewport={"width": 1365, "height": 900})
        page = context.new_page()
        try:
            first_query = categories[0]["search"]
            first_url = amazon_search_url(first_query, 1, "popularity-rank")
            page.goto(first_url, wait_until="domcontentloaded", timeout=45000)
            recover_captcha(page, first_url, state, state_path)
            confirm_delivery_once(page, config["postal_code"])

            for item in categories:
                category = item["code"]
                target = int(item["remaining"])
                query = item["search"]

                if load_agent1_state():
                    state["status"] = "stopped_simultaneous_captcha"
                    state["stop_reason"] = "Agent 1 est bloqué par un CAPTCHA; collecte arrêtée."
                    save_state(state_path, state)
                    raise CollectionStop(state["stop_reason"])

                known_asins, csv_counts = read_known_asins(config)
                output_rows = read_output_rows(output)
                valid = category_existing_count(output_rows, category)
                entry = state.setdefault("categories", {}).setdefault(category, {})
                ignored = Counter(entry.get("ignored_reasons", {}))
                errors = int(entry.get("errors", 0))
                sources_used = list(entry.get("sources_used", []))
                safe_print(
                    f"\n{category}: relu {len(known_asins)} ASIN connus et {csv_counts}; "
                    f"objectif restant {target}, déjà enregistrés {valid}."
                )
                state["active_category"] = category
                state["current_valid"] = valid
                state["current_target"] = target
                update_category_state(
                    state, category, target=target, valid=valid, status="en_cours",
                    ignored_reasons=dict(ignored), errors=errors,
                    sources_used=sources_used,
                )
                save_state(state_path, state)
                if valid >= target:
                    update_category_state(state, category, status="terminée", valid=valid)
                    save_state(state_path, state)
                    continue

                seen_in_category = {
                    row.get("asin", "").upper()
                    for row in output_rows
                    if row.get("categorie") == category and row.get("asin")
                }
                below_price_seen: set[str] = set()
                price_priority = int(config.get("price_priority_eur", 500))
                source_plan = [
                    ("bestseller", config["listing_pages"], price_priority),
                    ("novedades", config["new_release_pages"], price_priority),
                    ("plan", config["search_pages"], price_priority),
                    ("bestseller", config["listing_pages"], None),
                    ("novedades", config["new_release_pages"], None),
                    ("plan", config["search_pages"], None),
                ]
                exhausted_reason = "sources configurées parcourues sans atteindre la cible"
                for source, pages, price_floor in source_plan:
                    if valid >= target:
                        break
                    source_key = f"{source}_500plus" if price_floor is not None else source
                    if source_key not in sources_used:
                        sources_used.append(source_key)
                    empty_pages = 0
                    for page_number in pages:
                        if valid >= target:
                            break
                        try:
                            candidates = get_candidates(
                                page, query, source, int(page_number), state, state_path,
                                price_floor,
                            )
                        except CollectionStop:
                            raise
                        except Exception as error:
                            errors += 1
                            ignored[f"listing {source} page {page_number}: {error}"] += 1
                            update_category_state(
                                state, category, valid=valid, errors=errors,
                                ignored_reasons=dict(ignored), sources_used=sources_used,
                            )
                            save_state(state_path, state)
                            safe_print(f"{category} {source} page {page_number}: {error}")
                            continue

                        if not candidates:
                            empty_pages += 1
                            if empty_pages >= 2:
                                break
                            continue
                        empty_pages = 0
                        safe_print(
                            f"{category} / {source_key} page {page_number}: "
                            f"{len(candidates)} produits visibles."
                        )
                        for candidate in candidates:
                            if valid >= target:
                                break
                            asin = candidate["asin"].upper()
                            if (
                                asin in known_asins
                                or asin in seen_in_category
                                or (price_floor is not None and asin in below_price_seen)
                            ):
                                ignored["ASIN déjà connu ou déjà traité"] += 1
                                continue
                            try:
                                record, reason = collect_product(
                                    page, candidate, category, source_key, int(page_number),
                                    html_root, image_root, state, state_path,
                                    price_floor,
                                )
                                if record is None:
                                    ignored[reason] += 1
                                    if "seuil préférentiel" in reason:
                                        below_price_seen.add(asin)
                                    else:
                                        seen_in_category.add(asin)
                                    continue
                                append_record(output, record)
                                seen_in_category.add(asin)
                                known_asins.add(asin)
                                valid += 1
                                safe_print(f"  {asin}: {valid}/{target} — fiche valide.")
                            except CollectionStop:
                                raise
                            except Exception as error:
                                errors += 1
                                ignored[f"erreur fiche: {type(error).__name__}: {error}"] += 1
                                safe_print(f"  {asin}: erreur — {error}")
                            update_category_state(
                                state, category, valid=valid, errors=errors,
                                ignored_reasons=dict(ignored), sources_used=sources_used,
                                target=target, status="en_cours",
                            )
                            state["current_valid"] = valid
                            save_state(state_path, state)
                            time.sleep(random.uniform(*config["product_pause_seconds"]))
                        time.sleep(random.uniform(*config["product_pause_seconds"]))

                category_status = "terminée" if valid >= target else "épuisée"
                update_category_state(
                    state, category, valid=valid, target=target,
                    status=category_status, reason="" if valid >= target else exhausted_reason,
                    ignored_reasons=dict(ignored), errors=errors,
                    sources_used=sources_used,
                )
                state["current_valid"] = valid
                safe_print(
                    f"{category}: {category_status}, {valid}/{target}; "
                    f"{sum(ignored.values())} ignorés, {errors} erreurs."
                )
                save_state(state_path, state)

            state["status"] = "terminée"
            state["active_category"] = None
            state["current_valid"] = None
            state["current_target"] = None
            save_state(state_path, state)
        except CollectionStop as error:
            state["status"] = "arrêtée"
            state["stop_reason"] = str(error)
            save_state(state_path, state)
            safe_print(f"Collecte arrêtée: {error}")
            return 2
        except Exception as error:
            state["status"] = "erreur"
            state["stop_reason"] = f"{type(error).__name__}: {error}"
            save_state(state_path, state)
            safe_print(f"Erreur de collecte: {state['stop_reason']}")
            return 1
        finally:
            context.close()
            browser.close()
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Collecte Amazon.es NOVAVOX — Agent 3.")
    parser.add_argument("--config", type=Path, default=DEFAULT_CONFIG)
    parser.add_argument("--categories", nargs="+", help="Codes à traiter; défaut: toutes les catégories configurées.")
    parser.add_argument("--output-csv", type=Path, help="Remplace la destination CSV du fichier de configuration.")
    parser.add_argument("--state-json", type=Path, help="Remplace le fichier d’état du fichier de configuration.")
    args = parser.parse_args()
    config = load_config(args.config.resolve())
    if args.output_csv:
        config["output_csv"] = str(args.output_csv)
    if args.state_json:
        config["state_json"] = str(args.state_json)
    return collect_categories(config, args.categories)


if __name__ == "__main__":
    raise SystemExit(main())
