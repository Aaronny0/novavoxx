"""Prépare un CSV d'import NOVAVOX à partir des fiches officielles Icecat.

Pour chaque produit collecté (base SQLite), le script cherche la fiche Icecat par
code-barres (EAN/GTIN), puis par marque + référence fabricant. Il récupère en
français et en espagnol : titre, résumé, description, caractéristiques et photos
officielles (hébergées par Icecat), et écrit un CSV au format de l'import produits
du back-office (Back-office → Approvisionnement → Import, séparateur « ; »).

Les produits sont créés en BROUILLON par l'import : rien n'est publié avant
que vous ne les validiez (prix, stock, publication).

Compte Icecat : par défaut le compte public « openicecat-live » (catalogue Open
Icecat). Avec votre propre compte, mettez ICECAT_USERNAME=... dans .env.

Exemples :
    .\\.venv\\Scripts\\python.exe icecat_import.py --limit 10
    .\\.venv\\Scripts\\python.exe icecat_import.py
"""

from __future__ import annotations

import argparse
import csv
import html
import json
import os
import re
import sqlite3
import time
from pathlib import Path

import httpx
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent
load_dotenv(ROOT / ".env")
API = "https://live.icecat.biz/api/"
CACHE = ROOT / "data" / "icecat"
DB = ROOT / "data" / "database" / "cdiscount.db"

# Catégorie Icecat (nom anglais ou français) ou sous-catégorie collectée -> code catégorie NOVAVOX.
CATEGORY_MAP = {
    "laptops": "laptops", "notebooks": "laptops", "ordinateurs portables": "laptops",
    "ordinateur portable": "laptops", "ordinateur portable 2 en 1": "laptops", "chromebooks": "laptops",
    "monitors": "monitors", "pc monitors": "monitors", "moniteurs": "monitors", "écrans pc": "monitors",
    "tablets": "tablets", "tablettes": "tablets",
    "pcs/workstations": "desktops", "all-in-one pcs/workstations": "desktops", "pc/stations de travail": "desktops",
    "smartphones": "smartphones", "mobile phones": "smartphones", "smartwatches & sport watches": "smartwatches",
    "headphones & headsets": "headphones", "casques et écouteurs": "headphones",
    "keyboards": "peripherals", "mice": "peripherals", "webcams": "peripherals", "claviers": "peripherals", "souris": "peripherals",
    "printers": "printers", "multifunctionals": "printers", "imprimantes": "printers",
    "internal solid state drives": "storage", "external hard drives": "storage", "usb flash drives": "storage",
    "graphics cards": "components", "processors": "components", "motherboards": "components", "memory modules": "components",
    "routers": "networking", "network switches": "networking",
    "tvs": "tvs", "téléviseurs": "tvs", "projectors": "projectors", "data projectors": "projectors",
    "soundbar speakers": "home-cinema", "portable speakers": "speakers",
}


def clean_html(text: str | None) -> str:
    if not text:
        return ""
    text = re.sub(r"<\s*br\s*/?>", "\n", text, flags=re.I)
    text = re.sub(r"</\s*(p|li|div)\s*>", "\n", text, flags=re.I)
    text = re.sub(r"<\s*li[^>]*>", "- ", text, flags=re.I)
    text = re.sub(r"<[^>]+>", "", text)
    text = html.unescape(text).replace("\xa0", " ")
    text = re.sub(r"[ \t]+", " ", text)
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def fetch(client: httpx.Client, user: str, lang: str, gtin: str | None, brand: str | None, code: str | None) -> dict | None:
    key = gtin or f"{brand}_{code}"
    if not key or key == "None_None":
        return None
    cache = CACHE / f"{re.sub(r'[^A-Za-z0-9_-]', '_', key)}_{lang}.json"
    if cache.exists():
        data = json.loads(cache.read_text(encoding="utf-8"))
        return data or None
    attempts = []
    if gtin:
        attempts.append({"GTIN": gtin})
    if brand and code:
        attempts.append({"Brand": brand, "ProductCode": code})
    result = None
    for params in attempts:
        r = client.get(API, params={"UserName": user, "Language": lang, **params})
        if r.status_code == 200 and r.json().get("data"):
            result = r.json()["data"]
            break
        time.sleep(0.3)
    CACHE.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(result or {}, ensure_ascii=False), encoding="utf-8")
    return result


def to_texts(d: dict) -> tuple[str, str, str]:
    g = d["GeneralInfo"]
    title = g.get("Title") or g.get("ProductName") or ""
    short = (g.get("SummaryDescription") or {}).get("ShortSummaryDescription") or ""
    long_desc = clean_html((g.get("Description") or {}).get("LongDesc"))
    parts = [long_desc] if long_desc else []
    bullets = (g.get("BulletPoints") or {}).get("Values") or []
    if bullets:
        parts.append("\n".join(f"- {clean_html(b)}" for b in bullets if b))
    for grp in d.get("FeaturesGroups") or []:
        rows = []
        for f in grp.get("Features") or []:
            name = (((f.get("Feature") or {}).get("Name")) or {}).get("Value")
            value = f.get("PresentationValue")
            if name and value:
                rows.append(f"- **{name}** : {clean_html(value)}")
        if rows:
            parts.append(f"### {grp['FeatureGroup']['Name']['Value']}\n\n" + "\n".join(rows))
    return title, short, "\n\n".join(parts)


def images(d: dict, max_images: int) -> list[str]:
    urls = []
    for pic in sorted(d.get("Gallery") or [], key=lambda p: (p.get("IsMain") != "Y", int(p.get("No") or 99))):
        url = pic.get("Pic500x500") or pic.get("Pic")
        if url and url.startswith("https://") and url not in urls:
            urls.append(url)
    if not urls and (d.get("Image") or {}).get("Pic500x500"):
        urls.append(d["Image"]["Pic500x500"])
    return urls[:max_images]


def category_code(d: dict, sub: str | None) -> str | None:
    name = ((d["GeneralInfo"].get("Category") or {}).get("Name") or {}).get("Value") or ""
    return CATEGORY_MAP.get(name.strip().lower()) or CATEGORY_MAP.get((sub or "").strip().lower())


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--limit", type=int, default=0, help="Nombre max de produits (0 = tous).")
    p.add_argument("--max-images", type=int, default=8, help="Photos max par produit.")
    p.add_argument("--output", type=Path, default=ROOT / "data" / "exports" / "import_novavox_icecat.csv")
    a = p.parse_args()

    user = os.getenv("ICECAT_USERNAME", "openicecat-live")
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    rows = con.execute(
        "select gtin, manufacturer_reference, brand, price, subcategory from products order by id"
        + (f" limit {int(a.limit)}" if a.limit else "")
    ).fetchall()

    cols = ["reference", "sku", "category_code", "name_fr", "name_es", "brand", "price",
            "short_description_fr", "short_description_es", "description_fr", "description_es",
            "image_urls", "supplier_reference"]
    found = missing = no_cat = 0
    report = []
    a.output.parent.mkdir(parents=True, exist_ok=True)
    with httpx.Client(timeout=30, headers={"User-Agent": "novavox-catalog-import/1.0"}) as client, \
            a.output.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols, delimiter=";")
        w.writeheader()
        for r in rows:
            fr = fetch(client, user, "fr", r["gtin"], r["brand"], r["manufacturer_reference"])
            if not fr:
                missing += 1
                report.append(f"absent d'Icecat : {r['brand']} {r['manufacturer_reference']} ({r['gtin']})")
                continue
            code = category_code(fr, r["subcategory"])
            if not code:
                no_cat += 1
                report.append(f"catégorie inconnue : {fr['GeneralInfo'].get('Title')}")
                continue
            es = fetch(client, user, "es", r["gtin"], r["brand"], r["manufacturer_reference"])
            t_fr, s_fr, d_fr = to_texts(fr)
            t_es, s_es, d_es = to_texts(es) if es else ("", "", "")
            g = fr["GeneralInfo"]
            w.writerow({
                "reference": f"IC-{g['IcecatId']}",
                "sku": g.get("BrandPartCode") or r["manufacturer_reference"] or r["gtin"],
                "category_code": code,
                "name_fr": t_fr, "name_es": t_es,
                "brand": g.get("Brand") or r["brand"] or "",
                # Prix provisoire = prix de marché relevé ; à ajuster dans le back-office avant publication.
                "price": r["price"] or "",
                "short_description_fr": s_fr, "short_description_es": s_es,
                "description_fr": d_fr, "description_es": d_es,
                "image_urls": "|".join(images(fr, a.max_images)),
                "supplier_reference": r["gtin"] or "",
            })
            found += 1

    (a.output.with_suffix(".rapport.txt")).write_text("\n".join(report), encoding="utf-8")
    print(f"Fiches Icecat trouvées : {found} | absentes : {missing} | catégorie à mapper : {no_cat}")
    print(f"CSV : {a.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
