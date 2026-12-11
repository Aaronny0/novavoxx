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
from pathlib import Path
from typing import Any
from urllib.parse import quote_plus

from bs4 import BeautifulSoup
from playwright.sync_api import Page, sync_playwright

import bestseller_collect as bestseller
import collecte as existing
from bestseller_collect import is_out_of_stock


HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
KNOWN_ASINS = ROOT / "docs" / "reprise" / "asins_connus.txt"
OUTPUT = HERE / "fiches_bs_agent1.csv"
CONFIG = HERE / "config_bs_unique.json"
STATE = HERE / "etat_bs_unique.json"
HTML_DIR = HERE / "html"
IMAGE_DIR = HERE / "images"
FIELDS = [*existing.CSV_FIELDS, "source"]
WAIT_MIN_SECONDS = 1.5
WAIT_MAX_SECONDS = 3.5
LONG_PAUSE_SECONDS = 30
POSTAL_CODE = "28001"
CAPTCHA_MARKERS = (
    "captcha",
    "robot check",
    "enter the characters you see below",
    "validatecaptcha",
    "sorry, we just need to make sure you're not a robot",
)

CATEGORY_PATTERNS = {
    "desktops": r"\b(desktop|ordenador(?:es)?|sobremesa|mini[- ]?pc|torre|all[- ]in[- ]one|todo en uno)\b",
    "tablets": r"\b(tablet(?:s)?|tableta(?:s)?|ipad|galaxy\s+tab|fire\s+(?:hd|tablet)|matepad|(?:redmi|xiaomi)\s+pad|surface\s+(?:go|pro)|tab\s+(?:m|p|k)\d)\b",
    "printers": r"\b(impresora(?:s)?|printer(?:s)?|esc[aá]ner(?:es)?|scanner(?:s)?)\b",
    "components": r"\b(placa base|motherboard|tarjeta gr[aá]fica|graphics card|m[oó]dulo ram|memoria ram|fuente de alimentaci[oó]n|power supply|caja (?:de )?pc|pc case|ventilador (?:de )?pc|cpu cooler|refrigeraci[oó]n l[ií]quida)\b",
    "storage": r"\b(ssd|hdd|disco(?:s)? duro(?:s)?|hard drive|unidad(?:es)? flash|memoria usb|pen ?drive|nas|almacenamiento externo)\b",
    "networking": r"\b(router|enrutador|switch de red|network switch|wifi|wi-fi|repetidor|extensor de red|mesh|access point|punto de acceso|tarjeta de red|network adapter)\b",
    "refurbished-computing": r"\b(reacondicionad[oa]s?|renewed|refurbished|refurb)\b.*\b(ordenador|port[aá]til|laptop|computer|pc|desktop)\b|\b(ordenador|port[aá]til|laptop|computer|pc|desktop)\b.*\b(reacondicionad[oa]s?|renewed|refurbished|refurb)\b",
    "phone-accessories": r"\b(funda|case|protector de pantalla|screen protector|cargador|charger|cable usb|soporte para m[oó]vil|phone holder|power bank|bater[ií]a externa|accesorio para m[oó]vil)\b",
    "smartwatches": r"\b(smart ?watch|reloj inteligente|wearable)\b",
    "landline-phones": r"\b(tel[eé]fono(?:s)? fijo(?:s)?|landline|dect|inal[aá]mbrico(?:s)? fijo(?:s)?)\b",
    "refurbished-phones": r"\b(reacondicionad[oa]s?|renewed|refurbished|refurb)\b.*\b(smartphone|m[oó]vil|iphone|tel[eé]fono)\b|\b(smartphone|m[oó]vil|iphone|tel[eé]fono)\b.*\b(reacondicionad[oa]s?|renewed|refurbished|refurb)\b",
    "home-cinema": r"\b(home cinema|home theater|cine en casa|barra de sonido|soundbar|receptor av|surround sound|sistema de cine)\b",
    "speakers": r"\b(altavoz(?:es)?|speaker(?:s)?|subwoofer|monitor(?:es)? de audio|hi[- ]?fi|equipo de sonido)\b",
    "dj": r"\b(dj|controlador de dj|mezclador|mesa de mezclas|mixer|turntable|plato giradiscos)\b",
    "projectors": r"\b(proyector(?:es)?|projector(?:s)?|videoproyector)\b",
    "photo-video": r"\b(c[aá]mara(?:s)?|camera(?:s)?|objetivo(?:s)?|lens(?:es)?|mirrorless|videoc[aá]mara|camcorder|fotograf[ií]a)\b",
    "music-instruments": r"\b(instrumento(?:s)? musical(?:es)?|guitarra(?:s)?|piano(?:s)?|teclado(?:s)? musical(?:es)?|ukulele|bater[ií]a musical|viol[ií]n|musical instrument)\b",
    "nintendo": r"\b(nintendo|switch)\b",
    "merchandise": r"\b(merchandising|figura(?:s)?|figure(?:s)?|coleccionable(?:s)?|collectible|peluche(?:s)?|poster|p[oó]ster|merch)\b",
    "refurbished-games": r"\b(reacondicionad[oa]s?|renewed|refurbished|refurb)\b.*\b(videojuego|consola|gaming|playstation|xbox|nintendo)\b|\b(videojuego|consola|gaming|playstation|xbox|nintendo)\b.*\b(reacondicionad[oa]s?|renewed|refurbished|refurb)\b",
    "vacuums": r"\b(aspiradora(?:s)?|vacuum(?:s)?|robot aspirador|limpiador de suelos)\b",
    "breakfast": r"\b(cafetera(?:s)?|coffee maker|coffee machine|tostadora(?:s)?|toaster|hervidor(?:es)?|kettle|sandwichera(?:s)?)\b",
    "small-kitchen-appliances": r"\b(freidora(?:s)? de aire|air fryer|robot de cocina|procesador de alimentos|food processor|batidora(?:s)?|blender|licuadora(?:s)?|microondas|microwave|rice cooker|olla lenta|slow cooker)\b",
    "personal-care": r"\b(secador(?:es)? de pelo|hair dryer|depiladora(?:s)?|epilator|afeitadora(?:s)?|shaver|cepillo(?:s)? el[eé]ctrico(?:s)?|electric toothbrush|cuidado personal|personal care|masajeador(?:es)?)\b",
    "ironing-sewing": r"\b(plancha(?:s)?|iron(?:ing)?|m[aá]quina(?:s)? de coser|sewing machine|centro de planchado)\b",
    "appliance-parts": r"\b(repuesto(?:s)?|recambio(?:s)?|pieza(?:s)?|filtro(?:s)?|junta(?:s)?|manguera(?:s)?|spare part|replacement part|appliance accessory)\b",
    "decor": r"\b(decoraci[oó]n|decor|cuadro(?:s)?|wall art|jarr[oó]n|figura decorativa|espejo decorativo|adorno(?:s)?|marco(?:s)? de fotos)\b",
    "lighting": r"\b(l[aá]mpara(?:s)?|lamp(?:s)?|iluminaci[oó]n|lighting|aplique(?:s)?|bombilla(?:s)?|light bulb|luminaria(?:s)?)\b",
    "rugs": r"\b(alfombra(?:s)?|felpudo(?:s)?|tapete(?:s)?|rug(?:s)?|carpet(?:s)?)\b",
    "home-linen": r"\b(toalla(?:s)?|towel(?:s)?|cortina(?:s)?|curtain(?:s)?|ropa de hogar|textil(?:es)?|mantel(?:es)?|ropa de cama)\b",
    "sofas": r"\b(sof[aá](?:s)?|sofa(?:s)?|chaise longue|sill[oó]n reclinable|recliner|loveseat)\b",
    "chairs": r"\b(silla(?:s)?|chair(?:s)?|taburete(?:s)?|stool(?:s)?|banco(?:s)? de comedor)\b",
    "bedroom": r"\b(dormitorio|armario(?:s)?|wardrobe|c[oó]moda(?:s)?|dresser|mesita(?:s)? de noche|nightstand|mueble(?:s)? de dormitorio)\b",
    "bathroom-furniture": r"\b(mueble(?:s)? de ba[nñ]o|bathroom cabinet|bathroom vanity|lavabo con mueble|columna de ba[nñ]o)\b",
    "office-storage": r"\b(escritorio(?:s)?|desk(?:s)?|estanter[ií]a(?:s)?|shelf|archivador(?:es)?|filing cabinet|mueble de oficina|almacenamiento de oficina)\b",
    "mattresses": r"\b(colch[oó]n(?:es)?|mattress(?:es)?)\b",
    "bed-bases": r"\b(somier(?:es)?|base(?:s)? de cama|base tapizada|canap[eé] abatible|bed base|slatted bed base)\b",
    "duvets-pillows": r"\b(edred[oó]n(?:es)?|duvet(?:s)?|almohada(?:s)?|pillow(?:s)?|n[oó]rdico(?:s)?|comforter(?:s)?)\b",
    "bed-linen": r"\b(s[aá]bana(?:s)?|bed ?sheet(?:s)?|juego de cama|ropa de cama|funda n[oó]rdica|duvet cover)\b",
    "beds": r"\b(cama(?:s)?|bed frame(?:s)?|estructura(?:s)? de cama|cama tapizada)\b",
    "mattress-toppers": r"\b(sobrecolch[oó]n(?:es)?|topper(?:s)?|cubrecolch[oó]n(?:es)?)\b",
    "pools-spas": r"\b(piscina(?:s)?|pool(?:s)?|spa(?:s)?|jacuzzi|depuradora(?:s)? de piscina)\b",
    "barbecue": r"\b(barbacoa(?:s)?|parrilla(?:s)?|barbecue|bbq|plancha de exterior)\b",
    "garden-furniture": r"\b(mueble(?:s)? de jard[ií]n|muebles de exterior|silla de jard[ií]n|mesa de jard[ií]n|conjunto de jard[ií]n)\b",
    "garden-power-tools": r"\b(motosierra(?:s)?|chainsaw|cortasetos|desbrozadora(?:s)?|cortac[eé]sped|soplador(?:es)?|herramienta el[eé]ctrica de jard[ií]n|garden power tool)\b",
    "watering": r"\b(riego|manguera(?:s)?|aspersor(?:es)?|regadera(?:s)?|programador de riego|garden hose|watering)\b",
    "shade": r"\b(sombrilla(?:s)?|p[eé]rgola(?:s)?|toldo(?:s)?|vela(?:s)? de sombra|gazebo(?:s)?)\b",
    "gardening": r"\b(herramienta(?:s)? de jardiner[ií]a|pala(?:s)?|azada(?:s)?|tijera(?:s)? de podar|rastrillo(?:s)?|cultivador(?:es)?|maceta(?:s)?|garden tool)\b",
    "pets": r"\b(mascota(?:s)?|perro(?:s)?|gato(?:s)?|dog(?:s)?|cat(?:s)?|pet(?:s)?|acuario(?:s)?|peces|animal(?:es)?)\b",
    "garden-sheds": r"\b(caseta(?:s)? de jard[ií]n|cobertizo(?:s)?|shed(?:s)?|almac[eé]n de jard[ií]n|garden shed)\b",
    "garden-decor": r"\b(decoraci[oó]n de jard[ií]n|estatua(?:s)? de jard[ií]n|fuente(?:s)? de jard[ií]n|adorno(?:s)? de exterior|garden decor)\b",
    "outdoor-lighting": r"\b(iluminaci[oó]n exterior|l[aá]mpara(?:s)? solar(?:es)?|luz solar de jard[ií]n|aplique(?:s)? exterior(?:es)?|outdoor lighting)\b",
    "heating": r"\b(calefactor(?:es)?|radiador(?:es)?|estufa(?:s)?|calefacci[oó]n|heater(?:s)?|heating|convectores?)\b",
    "air-conditioning": r"\b(aire acondicionado|acondicionador(?:es)? de aire|climatizador(?:es)?|ventilador(?:es)?|air conditioner(?:s)?|dehumidifier(?:s)?)\b",
    "tools": r"\b(herramienta(?:s)?|taladro(?:s)?|atornillador(?:es)?|sierra(?:s)?|amoladora(?:s)?|llave(?:s)? inglesa(?:s)?|martillo(?:s)?|tool(?:s)?)\b",
    "site-equipment": r"\b(material de obra|equipo de construcci[oó]n|andamio(?:s)?|hormig[oó]n|cemento|obra|construction equipment|worksite)\b",
    "workshop": r"\b(banco(?:s)? de trabajo|equipamiento de taller|tornillo(?:s)? de banco|workbench(?:es)?|workshop|compresor(?:es)?)\b",
    "joinery": r"\b(carpinter[ií]a|puerta(?:s)?|ventana(?:s)?|bisagra(?:s)?|cerradura(?:s)?|woodworking|joinery)\b",
    "smart-home": r"\b(dom[oó]tica|smart home|hogar inteligente|enchufe(?:s)? inteligente(?:s)?|sensor(?:es)? inteligente(?:s)?|zigbee|z-wave|termostato(?:s)? inteligente(?:s)?)\b",
    "bathroom-plumbing": r"\b(grifo(?:s)? de ba[nñ]o|fontaner[ií]a de ba[nñ]o|ducha(?:s)?|alcachofa(?:s)? de ducha|bathroom faucet(?:s)?|shower(?:s)?|valve(?:s)?)\b",
    "kitchen-plumbing": r"\b(grifo(?:s)? de cocina|fontaner[ií]a de cocina|fregadero(?:s)?|kitchen faucet(?:s)?|kitchen tap(?:s)?|desag[uü]e de fregadero)\b",
    "electrical": r"\b(material el[eé]ctrico|interruptor(?:es)?|enchufe(?:s)?|regleta(?:s)?|cable(?:s)? el[eé]ctrico(?:s)?|electrical|socket(?:s)?|switch(?:es)?)\b",
    "paint-flooring": r"\b(pintura(?:s)?|barniz(?:es)?|suelo(?:s)? vin[ií]lico(?:s)?|revestimiento(?:s)? de suelo|flooring|laminado(?:s)?|pavimento(?:s)?|rodillo(?:s)? de pintura)\b",
    "outdoor-toys": r"\b(columpio(?:s)?|trampol[ií]n(?:es)?|tobog[aá]n(?:es)?|juguete(?:s)? de exterior|juguete(?:s)? de jard[ií]n|outdoor toy(?:s)?)\b",
    "construction-toys": r"\b(lego|bloque(?:s)? de construcci[oó]n|juguete(?:s)? de construcci[oó]n|construction toy(?:s)?|building block(?:s)?)\b",
    "board-games": r"\b(juego(?:s)? de mesa|board game(?:s)?|ajedrez|domin[oó]|juego(?:s)? educativo(?:s)?|card game(?:s)?|puzzle(?:s)?)\b",
    "dolls-plush": r"\b(mu[nñ]eca(?:s)?|peluche(?:s)?|plush(?:ie)?s?|doll(?:s)?|mu[nñ]eco(?:s)?)\b",
    "pretend-play": r"\b(disfraz(?:es)?|cocinita(?:s)?|juego(?:s)? de imitaci[oó]n|cocina de juguete|juego simb[oó]lico|role.?play|doctor kit)\b",
    "creative-play": r"\b(manualidad(?:es)?|plastilina|kit creativo|pintura infantil|craft(?:s)?|art set(?:s)?|juego(?:s)? de arte)\b",
    "bar-games": r"\b(futbol[ií]n|dardo(?:s)?|billar|mesa de billar|pinball|bar game(?:s)?|table football)\b",
    "baby-toys": r"\b(juguete(?:s)? para beb[eé]|baby toy(?:s)?|sonajero(?:s)?|mordedor(?:es)?|mantita de actividades|baby rattle(?:s)?)\b",
    "strollers": r"\b(cochecito(?:s)?|silla(?:s)? de paseo|carrito(?:s)? de beb[eé]|bugg(?:y|ies)|stroller(?:s)?|pushchair(?:s)?)\b",
    "car-seats": r"\b(silla(?:s)? de coche para beb[eé]|silla(?:s)? infantil(?:es)? para coche|car seat(?:s)?|isofix)\b",
    "nursery": r"\b(cuna(?:s)?|mueble(?:s)? para habitaci[oó]n de beb[eé]|cambiador(?:es)?|cuna colecho|nursery furniture)\b",
    "baby-feeding": r"\b(trona(?:s)?|biber[oó]n(?:es)?|sacaleches|alimentaci[oó]n de beb[eé]|baby bottle(?:s)?|high chair(?:s)?|breast pump(?:s)?)\b",
    "baby-safety": r"\b(barrera(?:s)? de seguridad para beb[eé]|baby gate(?:s)?|monitor(?:es)? para beb[eé]|seguridad infantil|baby safety|protector(?:es)? de enchufe)\b",
    "baby-bath": r"\b(ba[nñ]era(?:s)? para beb[eé]|higiene de beb[eé]|baby bath|asiento de ba[nñ]o para beb[eé]|toalla(?:s)? de beb[eé])\b",
    "baby-travel": r"\b(portabeb[eé]s|mochila(?:s)? portabeb[eé]s|cuna(?:s)? de viaje|baby carrier(?:s)?|travel cot(?:s)?|accesorio(?:s)? de viaje para beb[eé])\b",
    "diapers": r"\b(pa[nñ]al(?:es)?|diaper(?:s)?|toallita(?:s)? para beb[eé]|baby wipe(?:s)?)\b",
    "maternity": r"\b(premam[aá]|embarazo|lactancia|maternity|pregnancy|nursing wear|ropa de lactancia)\b",
    "baby-clothes": r"\b(ropa de beb[eé]|ropa para beb[eé]|ropa de reci[eé]n nacido|baby clothes|body(?:s)? de beb[eé]|pijama(?:s)? de beb[eé])\b",
    "cycling": r"\b(bicicleta(?:s)?|ciclismo|cycling|bicycle(?:s)?|bike(?:s)?|casco(?:s)? de bici)\b",
    "urban-mobility": r"\b(patinete(?:s)? el[eé]ctrico(?:s)?|scooter(?:s)? el[eé]ctrico(?:s)?|movilidad urbana|e-scooter(?:s)?|kick scooter(?:s)?)\b",
    "jewelry": r"\b(joyer[ií]a|joya(?:s)?|anillo(?:s)?|collar(?:es)?|pendiente(?:s)?|pulsera(?:s)?|reloj(?:es)?|jewelry|necklace(?:s)?|earrings?|bracelet(?:s)?|watch(?:es)?)\b",
    "luggage": r"\b(maleta(?:s)?|equipaje|bolso(?:s)? de viaje|mochila(?:s)?|luggage|suitcase(?:s)?|backpack(?:s)?|travel bag(?:s)?)\b",
    "car-parts": r"\b(repuesto(?:s)? de coche|pieza(?:s)? de autom[oó]vil|filtro(?:s)? de aceite|pastilla(?:s)? de freno|car parts?|spare parts?)\b",
    "tyres": r"\b(neum[aá]tico(?:s)?|tyres?|tires?|llanta(?:s)?)\b",
    "vehicles": r"\b(veh[ií]culo(?:s)?|autom[oó]vil(?:es)?|coche(?:s)? teledirigido(?:s)?|veh[ií]culo(?:s)? el[eé]ctrico(?:s)?|vehicles?|automotive)\b",
    "car-care": r"\b(limpieza de coche|cuidado del coche|detailing|car wash|pulimento(?:s)?|cera(?:s)? para coche|aspirador(?:es)? de coche)\b",
    "roof-racks": r"\b(barras de techo|portaequipajes|portabicicletas de techo|roof racks?|roof bars?)\b",
    "car-tools": r"\b(herramienta(?:s)? para autom[oó]vil|herramienta(?:s)? de coche|llave dinamom[eé]trica|gato hidr[aá]ulico|car tools?|esc[aá]ner obd)\b",
    "car-equipment": r"\b(equipamiento para coche|accesorio(?:s)? de coche|fundas? para asientos de coche|alfombrillas? de coche|car accessories)\b",
    "moto-equipment": r"\b(equipamiento motorista|casco(?:s)? de moto|chaqueta(?:s)? de moto|motocicleta(?:s)?|motorcycle gear|motorbike)\b",
    "car-electronics": r"\b(dashcam|c[aá]mara(?:s)? para coche|gps para coche|autoradio(?:s)?|electr[oó]nica de coche|car electronics|obd)\b",
    "camper": r"\b(autocaravana(?:s)?|caravana(?:s)?|camper(?:s)?|motorhome(?:s)?|camping car(?:s)?|accesorio(?:s)? para autocaravana)\b",
}


class CollectionStopped(RuntimeError):
    pass


class CaptchaBlocked(CollectionStopped):
    pass


def safe_print(message: str) -> None:
    encoding = sys.stdout.encoding or "utf-8"
    sys.stdout.write(message.encode(encoding, errors="backslashreplace").decode(encoding) + "\n")
    sys.stdout.flush()


def load_config() -> dict[str, Any]:
    config = json.loads(CONFIG.read_text(encoding="utf-8"))
    plan_queries = dict(existing.plan_searches())
    missing_patterns = [
        item["code"] for item in config["categories"]
        if item["code"] not in CATEGORY_PATTERNS
    ]
    if missing_patterns:
        raise ValueError(f"Filtres de catégorie absents: {', '.join(missing_patterns)}")
    for category in config["categories"]:
        if category["code"] not in plan_queries:
            raise ValueError(f"{category['code']} absent du plan.md")
        if category["query"] != plan_queries[category["code"]]:
            raise ValueError(f"Recherche incorrecte pour {category['code']}")
    return config


def load_state() -> dict[str, Any]:
    if not STATE.exists():
        return {"categories": {}}
    try:
        return json.loads(STATE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"categories": {}}


def write_state(state: dict[str, Any]) -> None:
    state["updated_at"] = time.strftime("%Y-%m-%dT%H:%M:%S%z")
    STATE.write_text(json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def read_output_rows() -> list[dict[str, str]]:
    if not OUTPUT.exists():
        return []
    with OUTPUT.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream, delimiter=";"))


def own_rows_for_category(category: str) -> list[dict[str, str]]:
    return [row for row in read_output_rows() if row.get("categorie") == category]


def all_csv_paths() -> list[Path]:
    excluded_dirs = {
        ".git",
        "node_modules",
        "__pycache__",
        ".venv",
        "venv",
        "html",
        "images",
        ".next",
        ".agent1-browser-profile",
        ".agent2-browser-profile",
        ".agent4-browser-profile",
    }
    found: list[Path] = []
    for directory, names, filenames in os.walk(ROOT):
        names[:] = [name for name in names if name not in excluded_dirs]
        for filename in filenames:
            if re.fullmatch(r"fiches.*\.csv", filename, re.I):
                found.append(Path(directory) / filename)
    return sorted(set(found))


def csv_asins(path: Path) -> set[str]:
    asins: set[str] = set()
    try:
        with path.open(encoding="utf-8-sig", newline="") as stream:
            sample = stream.read(4096)
            stream.seek(0)
            delimiter = ";" if sample.count(";") >= sample.count(",") else ","
            reader = csv.DictReader(stream, delimiter=delimiter)
            if reader.fieldnames and any(name.strip().casefold() == "asin" for name in reader.fieldnames):
                for row in reader:
                    asin = next(
                        (value for key, value in row.items() if key and key.strip().casefold() == "asin"),
                        "",
                    )
                    if asin and re.fullmatch(r"[A-Z0-9]{10}", asin.strip(), re.I):
                        asins.add(asin.strip().upper())
                return asins
        text = path.read_text(encoding="utf-8-sig", errors="ignore")
        for line in text.splitlines():
            match = re.match(r"\s*([A-Z0-9]{10})(?:[;,]|$)", line, re.I)
            if match:
                asins.add(match.group(1).upper())
    except OSError as error:
        safe_print(f"CSV illisible ignoré ({path.name}): {error}")
    return asins


def known_asins_before_category() -> tuple[set[str], list[Path], int]:
    known: set[str] = set()
    if KNOWN_ASINS.exists():
        with KNOWN_ASINS.open(encoding="utf-8-sig") as stream:
            for line in stream:
                match = re.search(r"\b[A-Z0-9]{10}\b", line, re.I)
                if match:
                    known.add(match.group(0).upper())
    paths = all_csv_paths()
    rows_read = 0
    own_path = OUTPUT.resolve()
    for path in paths:
        if path.resolve() == own_path:
            continue
        known.update(csv_asins(path))
        try:
            with path.open(encoding="utf-8-sig", newline="") as stream:
                rows_read += max(0, sum(1 for _ in csv.reader(stream, delimiter=";")) - 1)
        except OSError:
            pass
    return known, paths, rows_read


def ensure_output() -> None:
    if not OUTPUT.exists() or OUTPUT.stat().st_size == 0:
        with OUTPUT.open("w", encoding="utf-8-sig", newline="") as stream:
            csv.DictWriter(stream, fieldnames=FIELDS, delimiter=";").writeheader()
        return
    with OUTPUT.open(encoding="utf-8-sig", newline="") as stream:
        headers = next(csv.reader(stream, delimiter=";"), [])
    if headers != FIELDS:
        raise ValueError(f"En-tête inattendu dans {OUTPUT.name}: {headers}")


def append_record(record: dict[str, str]) -> None:
    with OUTPUT.open("a", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=FIELDS, delimiter=";")
        writer.writerow({field: record.get(field, "") for field in FIELDS})
        stream.flush()
        os.fsync(stream.fileno())


def random_pause() -> None:
    time.sleep(random.uniform(WAIT_MIN_SECONDS, WAIT_MAX_SECONDS))


def detect_captcha(page: Page, response: Any = None) -> bool:
    if response and response.status == 503:
        return True
    if existing.is_captcha(page):
        return True
    try:
        body = page.locator("body").inner_text(timeout=3000).casefold()
    except Exception:
        body = ""
    return any(marker in body or marker in page.url.casefold() for marker in CAPTCHA_MARKERS)


def captcha_pause(page: Page, state: dict[str, Any], category: str, response: Any = None) -> None:
    if not detect_captcha(page, response):
        return
    timeout = int(state.get("captcha_pause_seconds", 900))
    state["captcha"] = {
        "detected_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "pause_seconds": timeout,
        "url": page.url,
        "category": category,
        "action": "pause sans contournement",
    }
    state["categories"].setdefault(category, {})["status"] = "pause CAPTCHA 15 min"
    write_state(state)
    safe_print(f"CAPTCHA détecté ({category}); pause de {timeout // 60} min, sans contournement.")
    time.sleep(timeout)
    try:
        response_after = page.reload(wait_until="domcontentloaded", timeout=45000)
    except Exception:
        response_after = None
    if detect_captcha(page, response_after):
        state["categories"][category]["status"] = "bloquée CAPTCHA"
        state["categories"][category]["reason"] = "CAPTCHA toujours présent après la pause de 15 minutes"
        write_state(state)
        raise CaptchaBlocked("CAPTCHA toujours présent après la pause obligatoire de 15 minutes.")
    state["captcha"] = None
    state["categories"][category]["status"] = "en cours"
    write_state(state)


def dismiss_cookie_banner(page: Page) -> None:
    existing.dismiss_cookie_banner(page)


def confirm_delivery_destination(page: Page, state: dict[str, Any], category: str, url: str) -> None:
    response = page.goto(url, wait_until="domcontentloaded", timeout=60000)
    dismiss_cookie_banner(page)
    captcha_pause(page, state, category, response)
    if response and response.status >= 400:
        raise RuntimeError(f"HTTP {response.status} sur la première source")
    existing.set_delivery_postal_code(page, POSTAL_CODE)
    delivery = page.locator("#nav-global-location-popover-link").inner_text(timeout=5000)
    if POSTAL_CODE not in delivery:
        raise RuntimeError(f"Amazon.es n'a pas confirmé {POSTAL_CODE}")
    safe_print(f"Destination Amazon.es confirmée : {POSTAL_CODE}")


def candidate_rank(text: str, fallback: int) -> int:
    match = re.search(r"^\s*#\s*(\d+)\b", text)
    return int(match.group(1)) if match else fallback


def parse_price_amount(value: str) -> float:
    text = re.sub(r"[^\d,\.]", "", value)
    if not text:
        return 0.0
    if "," in text and "." in text:
        decimal = "," if text.rfind(",") > text.rfind(".") else "."
        grouping = "." if decimal == "," else ","
        text = text.replace(grouping, "").replace(decimal, ".")
    elif "," in text:
        text = text.replace(".", "").replace(",", ".")
    elif text.count(".") > 1:
        parts = text.split(".")
        text = "".join(parts[:-1]) + "." + parts[-1]
    try:
        return float(text)
    except ValueError:
        return 0.0


def list_candidates(
    page: Page,
    url: str,
    source: str,
    category: str,
    state: dict[str, Any],
) -> list[dict[str, Any]]:
    try:
        response = page.goto(url, wait_until="domcontentloaded", timeout=60000)
    except Exception as error:
        if detect_captcha(page):
            captcha_pause(page, state, category)
        raise RuntimeError(f"Échec d'ouverture de source {url}: {error}") from error
    dismiss_cookie_banner(page)
    captcha_pause(page, state, category, response)
    if response and response.status >= 400:
        raise RuntimeError(f"HTTP {response.status} sur la source {url}")
    page.wait_for_timeout(1000)
    raw = page.locator("body").evaluate(
        """body => {
          const selectors = [
            '#gridItemRoot',
            '[data-component-type="s-search-result"][data-asin]'
          ];
          const nodes = [...new Set(selectors.flatMap(selector => [...body.querySelectorAll(selector)]))];
          return nodes.map((card, index) => {
            const link = card.querySelector('a[href*="/dp/"]');
            const href = link?.href || '';
            const asin = (card.getAttribute('data-asin') || href.match(/\\/dp\\/([A-Z0-9]{10})/i)?.[1] || '').toUpperCase();
            const text = card.innerText || '';
            const title = card.querySelector('#productTitle, h2, [data-cy="title-recipe"]')?.innerText?.trim()
              || text.split('\\n').slice(1, 3).join(' ').trim();
            const price = card.querySelector('.a-price .a-offscreen')?.innerText?.trim() || '';
            return {asin, title, text, price, rank: index + 1};
          }).filter(item => /^[A-Z0-9]{10}$/.test(item.asin));
        }"""
    )
    results: list[dict[str, Any]] = []
    seen: set[str] = set()
    for item in raw:
        asin = item["asin"].upper()
        if asin in seen:
            continue
        seen.add(asin)
        results.append(
            {
                "asin": asin,
                "rank": candidate_rank(item["text"], item["rank"]),
                "title": item["title"],
                "listing_price": parse_price_amount(item.get("price", "")),
                "url": f"https://www.amazon.es/dp/{asin}",
                "source_type": source,
            }
        )
    return results


def source_page_url(path: str, page_number: int) -> str:
    url = f"https://www.amazon.es/gp/{path}"
    if page_number > 1:
        url += f"?pg={page_number}"
    return url


def category_source_pages(category: dict[str, Any], max_search_pages: int) -> list[tuple[str, str, int]]:
    sources: list[tuple[str, str, int]] = []
    for page_number in (1, 2):
        sources.append(
            (
                "best_sellers",
                f"bestseller_rang",
                page_number,
            )
        )
    for page_number in (1, 2):
        sources.append(("new_releases", "noveda_rang", page_number))
    for page_number in range(1, 4):
        sources.append(("high_price_search", "high_price_rang", page_number))
    for page_number in range(1, max_search_pages + 1):
        sources.append(("plan_search", "search_rang", page_number))
    return sources


def build_source_url(
    category: dict[str, Any],
    source_kind: str,
    page_number: int,
) -> str:
    if source_kind == "best_sellers":
        return source_page_url(f"bestsellers/{category['best_sellers_path']}", page_number)
    if source_kind == "new_releases":
        return source_page_url(f"new-releases/{category['best_sellers_path']}", page_number)
    url = "https://www.amazon.es/s?k=" + quote_plus(category["query"])
    if source_kind == "high_price_search":
        return f"{url}&s=price-desc-rank&rh=p_36%3A50000-&page={page_number}"
    return f"{url}&page={page_number}"


def category_relevant(category: str, title: str, bullets: list[str], specifications: list[dict[str, str]]) -> bool:
    pattern = CATEGORY_PATTERNS.get(category)
    if not pattern:
        return False
    text = " ".join(
        [
            title,
            " ".join(bullets),
            " ".join(
                f"{item.get('libelle', '')} {item.get('valeur', '')}"
                for item in specifications
            ),
        ]
    )
    if not re.search(pattern, text, re.I):
        return False
    if category == "refurbished-computing" and not re.search(
        r"\b(reacondicionad[oa]s?|renewed|refurbished|refurb)\b", text, re.I
    ):
        return False
    if category == "refurbished-phones" and not re.search(
        r"\b(reacondicionad[oa]s?|renewed|refurbished|refurb)\b", text, re.I
    ):
        return False
    if category == "refurbished-games" and not re.search(
        r"\b(reacondicionad[oa]s?|renewed|refurbished|refurb)\b", text, re.I
    ):
        return False
    if category == "desktops" and re.search(r"\b(tablet|tableta|port[aá]til|laptop)\b", title, re.I):
        return False
    if category == "tablets":
        if not re.search(pattern, title, re.I):
            return False
        if re.search(
            r"\b(?:tabletas? de escritura|tablets? de escritura|pizarra(?: digital)?|"
            r"tablero de dibujo|tableta gr[aá]fica|graphic tablet|drawing tablet|wacom|"
            r"memoria usb|pen drive|unidad flash|flash drive|usb flash|"
            r"almacenamiento externo|tarjeta de memoria|memory card)\b",
            title,
            re.I,
        ):
            return False
        if re.search(
            r"^\s*(?:funda|case|cover|carcasa|protector|screen protector|"
            r"teclado|keyboard|stylus|pencil|cargador|charger|soporte|stand|"
            r"accessor(?:y|ies)|accesorio(?:s)?)\b",
            title,
            re.I,
        ):
            return False
    if category == "printers" and re.search(r"\b(t[oó]ner|cartucho|tinta|ink cartridge|toner)\b", title, re.I):
        return False
    if category == "home-cinema" and re.search(r"\b(repuesto|replacement|pieza suelta)\b", title, re.I):
        return False
    if category == "nintendo" and re.search(r"\b(merchandising|figura|peluche|poster)\b", title, re.I):
        return False
    if category == "merchandise" and not re.search(r"\b(videojuego|gaming|nintendo|playstation|xbox|gamer|game)\b", text, re.I):
        return False
    if category == "beds" and re.search(r"\b(mesita|nightstand|bedside|cabecero solo)\b", title, re.I):
        return False
    if category == "garden-power-tools" and re.search(r"\b(juguete|toy|miniatura)\b", title, re.I):
        return False
    return True


def specification_conflict(
    category: str,
    title: str,
    specifications: list[dict[str, str]],
) -> str:
    if category not in {"desktops", "tablets", "refurbished-computing"}:
        return ""

    def processor_brand(text: str, title_text: bool = False) -> str:
        if re.search(r"\b(?:amd|ryzen|athlon|threadripper)\b", text, re.I):
            return "AMD"
        intel_pattern = (
            r"\b(?:intel\s+(?:core|celeron|pentium|atom|n\d{2,3})|"
            r"core\s+i[3579]|core\s+ultra|celeron|pentium|atom|alder lake|twin lake)\b"
        )
        if not title_text:
            intel_pattern = (
                r"\b(?:intel|core\s+i[3579]|core\s+ultra|celeron|pentium|atom|"
                r"alder lake|twin lake|n\d{2,3})\b"
            )
        if re.search(intel_pattern, text, re.I):
            return "Intel"
        return ""

    title_brand = processor_brand(title, title_text=True)
    processor_specs = " ".join(
        item.get("valeur", "")
        for item in specifications
        if re.search(
            r"(?:tipo|modelo|marca|fabricante).*(?:procesador|cpu)|"
            r"(?:procesador|cpu).*(?:tipo|modelo|marca|fabricante)",
            item.get("libelle", ""),
            re.I,
        )
    )
    spec_amd = bool(re.search(r"\b(?:amd|ryzen|athlon|threadripper)\b", processor_specs, re.I))
    spec_intel = bool(
        re.search(
            r"\b(?:intel|celeron|pentium|atom|core\s+i[3579]|core\s+ultra|alder lake|twin lake|n\d{2,3})\b",
            processor_specs,
            re.I,
        )
    )
    if spec_amd and spec_intel:
        return "Fiche technique contradictoire: plusieurs fabricants de processeur"
    if title_brand == "AMD" and spec_intel:
        return "Fiche technique contradictoire: marque du processeur différente du titre"
    if title_brand == "Intel" and spec_amd:
        return "Fiche technique contradictoire: marque du processeur différente du titre"

    def capacity_gb(value: str) -> float | None:
        match = re.search(r"(\d+(?:[.,]\d+)?)\s*(TB|GB|TO|GO)\b", value, re.I)
        if not match:
            return None
        amount = float(match.group(1).replace(",", "."))
        return amount * 1000 if match.group(2).casefold() in {"tb", "to"} else amount

    title_ram_match = re.search(
        r"\b(\d+(?:[.,]\d+)?)\s*(?:GB|GO)\s*(?:DDR\d+|LPDDR\dX?)?\s*(?:RAM|MEMORIA)\b|"
        r"\b(?:RAM|MEMORIA(?:\s+RAM)?)\s*(\d+(?:[.,]\d+)?)\s*(?:GB|GO)\b|"
        r"\b(\d+(?:[.,]\d+)?)\s*(?:GB|GO)\s*(?:DDR\d+|LPDDR\dX?)\b",
        title,
        re.I,
    )
    title_ram = next(
        (float(value.replace(",", ".")) for value in title_ram_match.groups() if value),
        None,
    ) if title_ram_match else None
    installed_ram = next(
        (
            capacity_gb(item.get("valeur", ""))
            for item in specifications
            if re.search(r"(?:installed|instalada?).*ram|ram.*(?:installed|instalada?)", item.get("libelle", ""), re.I)
            and capacity_gb(item.get("valeur", "")) is not None
        ),
        None,
    )
    if title_ram is not None and installed_ram is not None and abs(title_ram - installed_ram) > max(1, title_ram * 0.05):
        return "Fiche technique contradictoire: RAM installée différente du titre"

    title_storage_match = re.search(
        r"\b(\d+(?:[.,]\d+)?)\s*(TB|GB|TO|GO)\s*(?:SSD|HDD|NVME|M\.2|PCIE)\b",
        title,
        re.I,
    )
    title_storage = capacity_gb(title_storage_match.group(0)) if title_storage_match else None
    installed_storage = next(
        (
            capacity_gb(item.get("valeur", ""))
            for item in specifications
            if re.search(
                r"(?:capacidad|capacity).*(?:almacenamiento|storage|disco)|"
                r"(?:almacenamiento|storage|disco).*(?:capacidad|capacity)",
                item.get("libelle", ""),
                re.I,
            )
            and capacity_gb(item.get("valeur", "")) is not None
        ),
        None,
    )
    if title_storage is not None and installed_storage is not None and abs(title_storage - installed_storage) > max(10, title_storage * 0.05):
        return "Fiche technique contradictoire: stockage installé différent du titre"
    return ""


def product_brand(soup: BeautifulSoup, specifications: list[dict[str, str]]) -> str:
    for item in specifications:
        if re.search(r"^(brand|brand name|marca|marque)$", item.get("libelle", "").strip(), re.I):
            if item.get("valeur", "").strip():
                return item["valeur"].strip()
    return existing.select_text(soup, "#bylineInfo")


def record_from_product(
    page: Page,
    category: str,
    candidate: dict[str, Any],
    source_label: str,
    state: dict[str, Any],
) -> tuple[dict[str, str] | None, str]:
    asin = candidate["asin"]
    response = page.goto(candidate["url"], wait_until="domcontentloaded", timeout=60000)
    dismiss_cookie_banner(page)
    captcha_pause(page, state, category, response)
    if response and response.status >= 400:
        return None, f"HTTP {response.status} sur la fiche produit"
    title_locator = page.locator("#productTitle, #mas-atf-product-title-revamp, #btAsinTitle").first
    title_locator.wait_for(state="visible", timeout=15000)
    existing.hydrate_page(page)
    raw_html = page.content()
    soup = BeautifulSoup(raw_html, "html.parser")
    record = existing.extract_html_record(
        raw_html,
        {
            "asin": asin,
            "categorie": category,
            "rang": str(candidate["rank"]),
            "url": candidate["url"],
        },
    )
    record["source"] = f"{source_label}_{candidate['rank']}"
    record["note"] = ""
    record["nb_avis"] = ""
    record["repartition_etoiles"] = ""
    record["url"] = candidate["url"]
    record["puces"] = existing.json_cell(
        existing.select_texts(soup, "#feature-bullets li, #mas-product-feature li")
    )
    record["description"] = "\n\n".join(
        existing.select_texts(soup, "#productDescription, #dpx-product-description_feature_div")
    )
    specifications = bestseller.product_specifications(soup)
    record["caracteristiques"] = json.dumps(
        specifications, ensure_ascii=False, separators=(",", ":")
    )
    title = record.get("titre", "").strip()
    if not title:
        return None, "titre absent"
    if not record.get("prix", "").strip():
        return None, "aucun prix affiché sur la fiche"
    brand = product_brand(soup, specifications)
    if not brand:
        return None, "marque absente de la fiche"
    if bestseller.amazon_device_reason(title):
        return None, "appareil Amazon exclu"
    if not category_relevant(category, title, json.loads(record["puces"] or "[]"), specifications):
        return None, "produit hors sujet pour la catégorie"
    conflict = specification_conflict(category, title, specifications)
    if conflict:
        record["statut"] = "ignore"
        record["erreur"] = conflict
        return record, conflict
    availability = existing.select_text(soup, "#availability")
    if is_out_of_stock(availability):
        return None, "produit en rupture de stock"
    delivery = " ".join(
        existing.select_texts(
            soup,
            "#deliveryBlockMessage, #mir-layout-DELIVERY_BLOCK, "
            "#deliveryBlock_feature_div, #deliveryBlockContainer, #deliveryMessageMirId",
        )
    )
    if bestseller.exceeds_delivery_window(delivery):
        return None, "livraison annoncée au-delà de trois semaines"

    image_urls = existing.extract_gallery_urls(page)
    if not image_urls:
        return None, "aucune photo de galerie"
    product_image_dir = IMAGE_DIR / asin
    product_image_dir.mkdir(parents=True, exist_ok=True)
    already_saved = sorted(
        (path for path in product_image_dir.iterdir() if path.is_file()),
        key=lambda item: int(re.match(r"(\d+)", item.stem).group(1))
        if re.match(r"(\d+)", item.stem)
        else 999999,
    )
    local_images = [
        str(path.relative_to(HERE)).replace("/", "\\")
        for path in already_saved
    ]
    new_paths: list[Path] = []
    try:
        for image_url in image_urls:
            if len(new_paths) + len(local_images) >= len(image_urls):
                break
            image_response = page.request.get(image_url, timeout=30000)
            if not image_response.ok:
                raise RuntimeError(f"image HTTP {image_response.status}")
            data = image_response.body()
            extension = existing.image_extension(data)
            destination = product_image_dir / f"{len(local_images) + len(new_paths) + 1}{extension}"
            if destination.exists():
                continue
            destination.write_bytes(data)
            new_paths.append(destination)
        all_paths = [*already_saved, *new_paths]
        if not all_paths:
            return None, "aucune photo enregistrée"
        record["images_locales"] = json.dumps(
            [str(path.relative_to(HERE)).replace("/", "\\") for path in all_paths],
            ensure_ascii=False,
            separators=(",", ":"),
        )
        record["statut"] = "ok"
        record["erreur"] = ""
        record["note"] = ""
        record["nb_avis"] = ""
        record["repartition_etoiles"] = ""
        clean_html = bestseller.scrub_reviews(raw_html)
        clean_soup = BeautifulSoup(clean_html, "html.parser")
        if any(clean_soup.select(selector) for selector in bestseller.REVIEW_SELECTORS):
            raise RuntimeError("widgets d'avis encore présents après filtrage HTML")
        (HTML_DIR / f"{asin}.html").write_text(clean_html, encoding="utf-8")
        return record, ""
    except Exception:
        for path in new_paths:
            try:
                path.unlink()
            except OSError:
                pass
        try:
            if not any(product_image_dir.iterdir()):
                product_image_dir.rmdir()
        except OSError:
            pass
        raise


def category_counts(category: str) -> tuple[int, set[str]]:
    rows = own_rows_for_category(category)
    valid = [row for row in rows if row.get("statut") == "ok"]
    return len(valid), {row.get("asin", "").strip().upper() for row in rows if row.get("asin")}


def execute_category(
    page: Page,
    category_config: dict[str, Any],
    config: dict[str, Any],
    state: dict[str, Any],
) -> None:
    category = category_config["code"]
    external_asins, paths, rows_read = known_asins_before_category()
    valid_count, category_asins = category_counts(category)
    category_state = state["categories"].setdefault(category, {})
    target_total = int(category_state.get("target_total", valid_count + category_config["remaining"]))
    category_state.update(
        {
            "target_total": target_total,
            "remaining_at_start": category_config["remaining"],
            "valid": valid_count,
            "status": "en cours",
            "reason": "",
            "csv_files_read": len(paths),
            "csv_rows_read": rows_read,
            "known_asins_read": len(external_asins),
            "started_at": category_state.get("started_at") or time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        }
    )
    state["status"] = "collecting"
    state["active_category"] = category
    write_state(state)
    safe_print(
        f"\n{category}: cible {target_total}, déjà valides {valid_count}; "
        f"relecture de {len(paths)} CSV et {len(external_asins)} ASIN connus."
    )
    if valid_count >= target_total:
        category_state["status"] = "terminée"
        write_state(state)
        safe_print(f"{category}: objectif déjà atteint ({valid_count}/{target_total}).")
        return

    initial_url = f"https://www.amazon.es/gp/bestsellers/{category_config['best_sellers_path']}"
    if not state.get("destination_confirmed"):
        confirm_delivery_destination(page, state, category, initial_url)
        state["destination_confirmed"] = True
        write_state(state)

    processed: set[str] = set()
    ignored: Counter[str] = Counter()
    errors = 0
    total_candidates = 0
    source_pages = category_source_pages(category_config, int(config["max_search_pages"]))
    for source_kind, source_label, page_number in source_pages:
        if valid_count >= target_total:
            break
        url = build_source_url(category_config, source_kind, page_number)
        try:
            candidates = list_candidates(page, url, source_kind, category, state)
        except CaptchaBlocked:
            raise
        except Exception as error:
            errors += 1
            category_state["last_source_error"] = f"{url}: {error}"
            write_state(state)
            safe_print(f"{category}: source indisponible ({source_kind}, page {page_number}): {error}")
            random_pause()
            continue
        total_candidates += len(candidates)
        if source_kind in {"best_sellers", "new_releases"}:
            candidates.sort(
                key=lambda item: (
                    item.get("listing_price", 0) < 500,
                    -item.get("listing_price", 0)
                    if item.get("listing_price", 0) >= 500
                    else item.get("rank", 0),
                )
            )
        safe_print(
            f"{category}: {source_kind} page {page_number} — "
            f"{len(candidates)} candidats visibles."
        )
        for candidate in candidates:
            if valid_count >= target_total:
                break
            asin = candidate["asin"].upper()
            if asin in category_asins or asin in processed:
                continue
            if asin in external_asins:
                ignored["ASIN connu dans les fichiers historiques ou d'un autre agent"] += 1
                processed.add(asin)
                continue
            processed.add(asin)
            try:
                record, reason = record_from_product(
                    page,
                    category,
                    candidate,
                    source_label,
                    state,
                )
                if not record:
                    ignored[reason] += 1
                    continue
                if record.get("statut") == "ignore":
                    append_record(record)
                    category_asins.add(asin)
                    external_asins.add(asin)
                    ignored[reason] += 1
                    category_state["ignored"] = dict(ignored)
                    write_state(state)
                    safe_print(f"{category}: {asin} ignoré — {reason}")
                    continue
                append_record(record)
                category_asins.add(asin)
                valid_count += 1
                category_state["valid"] = valid_count
                category_state["records_added"] = int(category_state.get("records_added", 0)) + 1
                category_state["last_asin"] = asin
                category_state["last_title"] = record["titre"]
                category_state["last_source"] = record["source"]
                category_state["ignored"] = dict(ignored)
                category_state["errors"] = errors
                write_state(state)
                safe_print(
                    f"{category}: {valid_count}/{target_total} — {asin} — {record['titre']}"
                )
            except CaptchaBlocked:
                raise
            except Exception as error:
                errors += 1
                ignored[f"erreur fiche: {type(error).__name__}: {error}"] += 1
                category_state["errors"] = errors
                category_state["ignored"] = dict(ignored)
                write_state(state)
                safe_print(f"{category}: {asin} ignoré — {error}")
            random_pause()
            if len(processed) % 20 == 0:
                time.sleep(LONG_PAUSE_SECONDS)
        category_state["valid"] = valid_count
        category_state["candidate_count"] = total_candidates
        category_state["ignored"] = dict(ignored)
        category_state["errors"] = errors
        category_state["last_source"] = f"{source_kind}:page:{page_number}"
        write_state(state)
        random_pause()

    category_state["valid"] = valid_count
    category_state["candidate_count"] = total_candidates
    category_state["ignored"] = dict(ignored)
    category_state["errors"] = errors
    category_state["finished_at"] = time.strftime("%Y-%m-%dT%H:%M:%S%z")
    if valid_count >= target_total:
        category_state["status"] = "terminée"
        category_state["reason"] = ""
    else:
        category_state["status"] = "épuisée"
        category_state["reason"] = (
            f"Sources épuisées: {valid_count}/{target_total} fiches valides; "
            f"{total_candidates} candidats consultés."
        )
    write_state(state)
    safe_print(
        f"{category}: {category_state['status']} — {valid_count}/{target_total}, "
        f"{total_candidates} candidats, {sum(ignored.values())} ignorés."
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Collecte Amazon.es NOVAVOX avec un collecteur unique.")
    parser.add_argument("--category", help="Ne traiter qu'un code catégorie configuré.")
    parser.add_argument("--no-start-delay", action="store_true")
    args = parser.parse_args()
    config = load_config()
    if args.category:
        config["categories"] = [
            item for item in config["categories"] if item["code"] == args.category
        ]
        if not config["categories"]:
            parser.error(f"Catégorie non configurée: {args.category}")
    ensure_output()
    state = load_state()
    state.setdefault("categories", {})
    state["agent"] = "collecteur unique"
    state["status"] = "configured"
    state["browser"] = "Edge visible via Playwright channel msedge; headless=false"
    state["output"] = OUTPUT.name
    state["config"] = CONFIG.name
    state["active_category"] = None
    state["destination_confirmed"] = False
    state["captcha_pause_seconds"] = int(config["captcha_pause_seconds"])
    state["captcha"] = None
    write_state(state)

    delay = 0 if args.no_start_delay else int(config.get("start_delay_seconds", 60))
    if delay:
        safe_print(f"Départ différé de {delay} secondes.")
        time.sleep(delay)

    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                channel="msedge",
                headless=False,
            )
            context = browser.new_context(
                locale="es-ES",
                viewport={"width": 1365, "height": 900},
            )
            page = context.new_page()
            page.set_default_timeout(15000)
            try:
                for category_config in config["categories"]:
                    execute_category(page, category_config, config, state)
            finally:
                context.close()
                browser.close()
    except CollectionStopped as error:
        state["status"] = (
            "bloquée CAPTCHA" if isinstance(error, CaptchaBlocked) else "arrêtée"
        )
        state["stop_reason"] = str(error)
        write_state(state)
        safe_print(f"Collecte arrêtée, état reprenable: {error}")
        return 2
    except KeyboardInterrupt:
        state["status"] = "interrompue manuellement"
        state["stop_reason"] = "Interruption clavier; reprise au prochain lancement."
        write_state(state)
        return 130
    except Exception as error:
        state["status"] = "erreur"
        state["stop_reason"] = f"{type(error).__name__}: {error}"
        write_state(state)
        safe_print(f"Collecte interrompue: {state['stop_reason']}")
        return 1

    state["status"] = "terminée"
    state["active_category"] = None
    state["stop_reason"] = ""
    write_state(state)
    safe_print("Toutes les catégories configurées ont été traitées.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
