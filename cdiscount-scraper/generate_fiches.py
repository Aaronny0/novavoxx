"""Fiches NOVAVOX rédigées à partir des caractéristiques techniques, pour les produits absents d'Icecat.

Les textes sont générés (pas de reprise des descriptions du site source), les photos sont
des visuels d'illustration Unsplash (comme le catalogue de démo). Sortie : CSV d'import
du back-office (séparateur « ; »), produits créés en brouillon.
"""
from __future__ import annotations

import csv, json, re, sqlite3, zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB = ROOT / "data" / "database" / "cdiscount.db"
OUT = ROOT / "data" / "exports" / "import_novavox_fiches.csv"
PHOTOS = ["1484788984921-03950022c9ef", "1496181133206-80ce9b88a853", "1515343480029-43cdfe6b6aae",
          "1531297484001-80022131f5a1", "1543145223-1f9043516739", "1587614382346-4ec70e388b28",
          "1593642632823-8f785ba67e45", "1593642702821-c8da6771f0c6", "1603302576837-37561b2e2302",
          "1611078489935-0cb964de46d6", "1629131726692-1accd0c53ce0", "1650265424401-9d34eecae180"]
NONAME = {"LPNAWZ", "BOUZERARA", "NOTODD", "MICREAR", "AUUSDA", "VANWIN", "GINAWE", "AIMACHINEU", "SVMIY", "DALIFER", "YONIS"}


def missing_in_icecat(r) -> bool:
    key = r["gtin"] or f"{r['brand']}_{r['manufacturer_reference']}"
    f = ROOT / "data" / "icecat" / (re.sub(r"[^A-Za-z0-9_-]", "_", key) + "_fr.json")
    return not f.exists() or json.loads(f.read_text(encoding="utf-8")) == {}


def first(pattern, *texts, flags=re.I):
    for t in texts:
        m = re.search(pattern, t or "", flags)
        if m:
            return m
    return None


def parse(name: str, specs: dict[str, str]) -> dict:
    sp = lambda k: (specs.get(k) or "").replace("‎", "").split("\n")[0].strip()
    d = {}
    m = first(r"(\d{2}(?:[.,]\d)?)\s*(?:\"|''|”|pouces|po\b)", name, specs.get("Grand écran", ""), specs.get("Taille de l'écran", ""))
    d["screen"] = re.sub(r",0$", "", m.group(1).replace(".", ",")) if m else ""
    m = first(r"(Apple M\d(?: Pro| Max)?|\bM[1-4](?: Pro| Max)?\b|Intel\s*®?\s*Core™?\s*(?:Ultra\s*)?\d[\w-]*(?:\s*\d{3,5}[A-Z]{0,2})?|Core\s*i\d[\s-]*\d{4,5}[A-Z]{0,2}|\bi[3579][\s-]\d{4,5}[A-Z]{0,2}|Core\s*i\d|Intel\s*(?:Celeron\s*)?N\d{2,4}|Celeron\s*N?\d+|Intel\s*Core\s*\d{3,4}[A-Z]?|AMD\s*Ryzen\s*(?:AI\s*)?\d\s*(?:PRO\s*)?\d{3,4}\w*|Ryzen\s*\d\s*(?:PRO\s*)?\d{3,4}\w*|AMD\s*Ryzen\s*\d|Ryzen\s*\d|Snapdragon[®\s]*[\w ]+?Gen \d|MediaTek\s*\w+)", name, sp("CPU"), sp("Processeur"))
    d["cpu"] = re.sub(r"[®™]", "", m.group(1)).replace("  ", " ").strip() if m else ""
    m = first(r"(\d{1,2})\s*Go(?:\s*(?:de\s*)?RAM|\s*(?:LP)?DDR)", name) or first(r"RAM\s*:?\s*(\d{1,2})\s*Go", name) or first(r"^(\d{1,2})\s*Go", sp("RAM"))
    if not m and re.search(r"\b(\d{1,2})\s*Go\b.*\b(\d{3,4})\s*Go\b", name):
        m = re.search(r"\b(\d{1,2})\s*G[oO]\b", name)
    d["ram"] = f"{m.group(1)} Go" if m else ""
    m = first(r"(\d(?:[.,]\d)?)\s*To\s*(?:SSD|eMMC)?|(\d{3,4})\s*G[oO]\s*(?:de\s*)?(?:SSD|eMMC|ROM|stockage)?", name)
    m2 = first(r"(?:SSD|ROM|Stockage)\s*(?:M\.2\s*)?(\d{3,4})\s*Go|(?:SSD|eMMC)\s*(\d)\s*To", name)
    m = m2 or m
    if m:
        g = [x for x in m.groups() if x][0]
        d["storage"] = f"{g} To" if ("To" in m.group(0)) else f"{g} Go"
    else:
        d["storage"] = sp("Stockage principal")
    d["storage_type"] = "eMMC" if "emmc" in name.lower() else "SSD"
    m = first(r"(RTX\s*\d{4}(?:\s*Ti)?|GTX\s*\d{4})", name, sp("Processeur graphique"))
    d["gpu"] = m.group(1) if m else sp("Processeur graphique")[:60]
    os_ = sp("Système d'exploitation") or sp("OS pré-installé")
    if re.search(r"sans windows|free ?dos|sans os", name, re.I):
        os_ = "Sans système d'exploitation"
    elif not os_:
        m = first(r"(Windows\s*1[01]\s*(?:Pro|PRO|Famille)?|Win\s*1[01](?:\s*Pro)?|Chrome\s*OS|macOS)", name)
        os_ = m.group(1) if m else ""
    os_ = re.sub(r"(?i)^win(?:dows)?\s*(1[01])\s*(pro|famille|home)?$", lambda m: "Windows " + m.group(1) + (" " + m.group(2).capitalize() if m.group(2) else ""), os_.strip())
    d["os"] = os_.replace("PRO", "Pro")
    d["res"] = "Full HD" if re.search(r"FHD|1920\s*[x*]\s*1080", name + sp("Résolution"), re.I) else ("WUXGA" if "WUXGA" in name else "")
    for k, s in (("weight", "Poids"), ("color", "Couleur"), ("keyboard", "Type de clavier"), ("warranty", "Garantie (²)")):
        d[k] = sp(s)
    m = first(r"\((20\d\d)\)", name)
    d["year"] = m.group(1) if m else ""
    if d["gpu"].lower() in {"lntel", "intel", "amd"} or len(d["gpu"]) < 4:
        d["gpu"] = {"lntel": "Intel (intégrée)", "intel": "Intel (intégrée)", "amd": "AMD (intégrée)"}.get(d["gpu"].lower(), "")
    return d


def model_of(name: str, brand: str) -> str:
    t = re.sub(r"(?i)^(pc portable( gamer)?|ordinateur portable|pc tout-en-un)\s*[-:|]?\s*", "", name)
    t = re.sub(rf"(?i)^{re.escape(brand)}\s*[-:]?\s*", "", t)
    t = re.sub(r"(?i)^(pc portable( gamer)?|ordinateur portable|apple)\s*[-:]?\s*", "", t)
    t = re.split(r"\s+[-:–|•]\s+|,|\s\d{2}(?:[.,]\d)?\s*(?:\"|''|”)|\s\d{2}[.,]\d\s|\s(?:Intel|AMD|Apple M|M\d\b|i\d-|RAM|\d+\s*Go)", t)[0]
    t = re.split(r"\(|-\s|\s(?:Intel|AMD|Windows|Win|Core|Ryzen)|\s\d{2}(?:[.,]\d)?(?:\"|'')", t)[0].strip(" -:")
    t = re.sub(r"\s+(Core|Ryzen|Intel).*$|\s*\d{2}(?:[.,]\d)?\s*(?:\"|'')\s*$", "", t).strip(" -:")
    if re.fullmatch(r"[\d\s.,]*", t): t = ""
    return "" if (brand.upper() in NONAME or len(t) > 40 or len(t) < 2) else t


def category(name: str, cond: str) -> str:
    n = name.lower()
    if cond != "Neuf" or "reconditionn" in n:
        return "refurbished-computing"
    if "tout-en-un" in n:
        return "desktops"
    if re.search(r"\bpad\b|tablette", n):
        return "tablets"
    if re.search(r"gamer|gaming|rtx|gtx", n):
        return "gaming-pc"
    return "laptops"


KIND = {"laptops": ("PC portable", "Portátil"), "gaming-pc": ("PC portable gamer", "Portátil gaming"),
        "desktops": ("PC tout-en-un", "PC todo en uno"), "tablets": ("Tablette", "Tableta"),
        "refurbished-computing": ("PC portable reconditionné", "Portátil reacondicionado")}
COND_ES = {"Neuf": "Nuevo", "État correct": "Estado correcto", "Très bon état": "Muy buen estado", "Excellent état": "Excelente estado"}


def texts(brand: str, model: str, cat: str, cond: str, d: dict) -> dict:
    kind_fr, kind_es = KIND[cat]
    if cat == "refurbished-computing" and re.search(r"pad", model.lower()):
        kind_fr, kind_es = "Tablette reconditionnée", "Tableta reacondicionada"
    b = brand.title() if brand.isupper() and len(brand) > 4 else brand
    head = " ".join(x for x in [b, model] if x)
    specs = [x for x in [f'{d["screen"]}"' if d["screen"] else "", d["cpu"], f'{d["ram"]} RAM' if d["ram"] else "",
                         f'{d["storage_type"]} {d["storage"]}'.replace("stockage ", "") if d["storage"] else ""] if x]
    name_fr = f"{head} – {kind_fr} " + " · ".join(specs) if specs else f"{head} – {kind_fr}"
    specs_es = [s.replace(" Go", " GB").replace(" To", " TB") for s in specs]
    name_es = f"{head} – {kind_es} " + " · ".join(specs_es) if specs_es else f"{head} – {kind_es}"
    if d["year"]:
        name_fr += f" ({d['year']})"; name_es += f" ({d['year']})"
    gb = lambda s: s.replace(" Go", " GB").replace(" To", " TB")
    use_fr = {"gaming-pc": "le jeu et la création", "tablets": "la mobilité et le multimédia", "desktops": "la famille et le bureau"}.get(cat, "le travail, les études et le multimédia")
    use_es = {"gaming-pc": "el juego y la creación", "tablets": "la movilidad y el multimedia", "desktops": "la familia y la oficina"}.get(cat, "el trabajo, los estudios y el multimedia")
    s_fr = ", ".join(x for x in [f'écran {d["screen"]}" {d["res"]}'.strip() if d["screen"] else "", d["cpu"], f'{d["ram"]} de RAM' if d["ram"] else "", f'{d["storage_type"]} {d["storage"]}'.replace("stockage ", "") if d["storage"] else ""] if x)
    s_es = ", ".join(x for x in [f'pantalla {d["screen"]}" {d["res"]}'.strip() if d["screen"] else "", d["cpu"], f'{gb(d["ram"])} de RAM' if d["ram"] else "", f'{d["storage_type"]} {gb(d["storage"])}' if d["storage"] else ""] if x)
    short_fr = f"{kind_fr} {b} : {s_fr}." if s_fr else f"{kind_fr} {b}."
    short_es = f"{kind_es} {b}: {s_es}." if s_es else f"{kind_es} {b}."
    rows_fr = [("État", cond), ("Écran", f'{d["screen"]}" {d["res"]}'.strip() if d["screen"] else ""), ("Processeur", d["cpu"]),
               ("Mémoire vive", d["ram"]), ("Stockage", f'{d["storage_type"]} {d["storage"]}'.replace("stockage ", "") if d["storage"] else ""),
               ("Carte graphique", d["gpu"]), ("Système", d["os"]), ("Clavier", d["keyboard"]), ("Couleur", d["color"]),
               ("Poids", d["weight"]), ("Garantie", d["warranty"])]
    rows_es = [("Estado", COND_ES.get(cond, cond)), ("Pantalla", f'{d["screen"]}" {d["res"]}'.strip() if d["screen"] else ""), ("Procesador", d["cpu"]),
               ("Memoria RAM", gb(d["ram"])), ("Almacenamiento", f'{d["storage_type"]} {gb(d["storage"])}' if d["storage"] else ""),
               ("Tarjeta gráfica", d["gpu"]), ("Sistema", d["os"].replace("Sans système d'exploitation", "Sin sistema operativo")),
               ("Teclado", d["keyboard"]), ("Color", d["color"]), ("Peso", d["weight"]), ("Garantía", d["warranty"].replace("ans", "años").replace("an", "año"))]
    refurb_fr = f"\n\nProduit reconditionné, état : **{cond}**. Il a été contrôlé et remis en état ; des traces d'usage peuvent être visibles selon l'état indiqué." if cond != "Neuf" else ""
    refurb_es = f"\n\nProducto reacondicionado, estado: **{COND_ES.get(cond, cond)}**. Ha sido revisado y puesto a punto; pueden verse marcas de uso según el estado indicado." if cond != "Neuf" else ""
    desc_fr = (f"{head} est un {kind_fr[0].lower() + kind_fr[1:]} pensé pour {use_fr}." + (f" Il associe {s_fr}." if s_fr else "") + refurb_fr
               + "\n\n### Caractéristiques\n\n" + "\n".join(f"- **{k}** : {v}" for k, v in rows_fr if v)
               + "\n\n*Photos d'illustration, non contractuelles.*")
    desc_es = (f"{head} es un {kind_es[0].lower() + kind_es[1:]} pensado para {use_es}." + (f" Combina {s_es}." if s_es else "") + refurb_es
               + "\n\n### Características\n\n" + "\n".join(f"- **{k}**: {v}" for k, v in rows_es if v)
               + "\n\n*Fotos ilustrativas, no contractuales.*")
    return {"name_fr": name_fr[:200], "name_es": name_es[:200], "short_description_fr": short_fr, "short_description_es": short_es,
            "description_fr": desc_fr, "description_es": desc_es}


def main() -> None:
    con = sqlite3.connect(DB); con.row_factory = sqlite3.Row
    cols = ["reference", "sku", "category_code", "name_fr", "name_es", "brand", "price", "short_description_fr",
            "short_description_es", "description_fr", "description_es", "image_urls", "supplier_reference"]
    skipped, n = [], 0
    with OUT.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols, delimiter=";"); w.writeheader()
        for r in con.execute("select * from products order by id"):
            if not missing_in_icecat(r):
                continue
            if float(r["price"] or 0) <= 0:
                skipped.append(f"prix absent : {r['name']}"); continue
            specs = {}
            for s in con.execute("select specification_name n, specification_value v from product_specifications where product_id=?", (r["id"],)):
                specs.setdefault(s["n"], s["v"])
            name = (r["name"] or "").replace("‑", "-")
            cond = (specs.get("Sous-état") or "Neuf").strip()
            if cond == "Neuf":
                m = re.search(r"Reconditionné\s*-\s*(Etat correct|Très bon état|Excellent état)", name, re.I)
                if m: cond = m.group(1).replace("Etat", "État")
            brand = "HP" if r["brand"] == "HP - POLY" else r["brand"]
            cat = category(name, cond)
            d = parse(name, specs)
            if cat == "tablets": d["storage_type"] = "stockage"
            t = texts(brand, model_of(name, brand), cat, cond, d)
            h = zlib.crc32((r["gtin"] or str(r["id"])).encode())
            pics = [PHOTOS[h % len(PHOTOS)], PHOTOS[(h // 7 + 1) % len(PHOTOS)]]
            if pics[0] == pics[1]: pics[1] = PHOTOS[(h + 1) % len(PHOTOS)]
            key = r["gtin"] or r["manufacturer_reference"]
            w.writerow({"reference": f"NV-PC-{key}", "sku": f"NV-{key}", "category_code": cat, "brand": brand.title() if brand in NONAME else brand,
                        "price": f"{float(r['price']):.2f}", "supplier_reference": r["gtin"] or "",
                        "image_urls": "|".join(f"https://images.unsplash.com/photo-{p}?w=800&h=1000&fit=crop&auto=format&q=80" for p in pics), **t})
            n += 1
    print(f"fiches : {n} | ignorées : {len(skipped)}", *skipped, sep="\n")


if __name__ == "__main__":
    main()
