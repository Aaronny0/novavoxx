"""Collecte Mission Gaming — PARTIE COPILOT (dossier amazon-es-collecte/).

Navigateur : Playwright Firefox (pw.firefox.launch) pour ne pas gêner
  - Chrome/VS Code (Antigravity)
  - Edge/Cursor (Antigravity)

Principe "une fiche, plusieurs sous-menus" :
  - Un ASIN n'est collecté qu'une fois.
  - Les fiches existantes (monitors, laptops, gaming-pc) sont rangées dans leurs
    sous-menus sans re-collecte (colonne source mise à jour).
  - COPILOT_CSV = fiches de l'autre agent (relu avant chaque sous-menu).

Reprise automatique : relancer le même script reprend là où il s'est arrêté.
"""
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
from urllib.parse import quote_plus

from bs4 import BeautifulSoup
from playwright.sync_api import Page, sync_playwright

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import collecte_bestsellers as cb

# ── Chemins ───────────────────────────────────────────────────────────────────
OUTPUT_CSV    = HERE / "fiches.csv"
COPILOT_CSV   = HERE.parent / "amazon-es-collecte-antigravity" / "fiches.csv"
PROGRESS_FILE = HERE / "progression_gaming.md"
REPORT_FILE   = HERE / "rapport_gaming.md"
STATE_FILE    = HERE / "etat_gaming_copilot.json"
DIAG_FILE     = HERE / "debug" / "diagnostic_gaming.md"
ERROR_LOG     = HERE / "debug" / "erreurs_gaming.log"

# ── Sections / sous-menus ─────────────────────────────────────────────────────
SECTIONS: list[dict[str, Any]] = [
    # ── Écrans ────────────────────────────────────────────────────────────────
    {
        "section": "monitors",
        "title": "Écrans gaming",
        "submenus": [
            {
                "code": "ecrans-best-sellers", "cat": "monitors", "target": 100,
                "bs": [
                    "https://www.amazon.es/gp/bestsellers/computers/937992031",
                ],
                "nr": [
                    "https://www.amazon.es/gp/new-releases/computers/937992031",
                ],
                "search": ["monitor gaming", "pantalla gaming"],
            },
            {
                "code": "ecrans-360hz", "cat": "monitors", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "monitor gaming 360hz",
                    "monitor 360 hz gaming",
                    "pantalla 360hz gaming",
                ],
            },
            {
                "code": "ecrans-240hz", "cat": "monitors", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "monitor gaming 240hz",
                    "monitor 240 hz gaming",
                    "pantalla gaming 240hz",
                ],
            },
            {
                "code": "ecrans-180hz", "cat": "monitors", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "monitor gaming 180hz",
                    "monitor 165hz gaming",
                    "monitor 144hz gaming",
                ],
            },
            {
                "code": "ecrans-24", "cat": "monitors", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "monitor gaming 24 pulgadas",
                    "pantalla 24 pulgadas gaming",
                    'monitor 24" gaming',
                ],
            },
            {
                "code": "ecrans-27", "cat": "monitors", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "monitor gaming 27 pulgadas",
                    "pantalla 27 pulgadas gaming",
                    'monitor 27" gaming',
                ],
            },
            {
                "code": "ecrans-32", "cat": "monitors", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "monitor gaming 32 pulgadas",
                    "pantalla 32 pulgadas gaming",
                    'monitor 32" gaming',
                ],
            },
            {
                "code": "ecrans-4k", "cat": "monitors", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "monitor gaming 4k",
                    "monitor 4k 144hz gaming",
                    "pantalla 4k uhd gaming",
                ],
            },
            {
                "code": "ecrans-2k", "cat": "monitors", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "monitor gaming 2k",
                    "monitor 2560x1440 gaming",
                    "monitor qhd gaming",
                    "pantalla wqhd gaming",
                ],
            },
            {
                "code": "ecrans-oled-ultrawide", "cat": "monitors", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "monitor oled gaming",
                    "monitor ultrawide gaming",
                    "monitor curvo ultrawide gaming",
                    "monitor 21:9 gaming",
                    "pantalla oled curva gaming",
                ],
            },
        ],
    },
    # ── Supports d'écrans ─────────────────────────────────────────────────────
    {
        "section": "monitor-arms",
        "title": "Supports d'écrans",
        "submenus": [
            {
                "code": "bras-simple", "cat": "monitor-arms", "target": 100,
                "bs": [
                    "https://www.amazon.es/gp/bestsellers/computers/26957186031",
                ],
                "nr": [
                    "https://www.amazon.es/gp/new-releases/computers/26957186031",
                ],
                "search": [
                    "brazo monitor simple escritorio",
                    "soporte brazo monitor simple gas",
                    "bras ecran simple bureau",
                ],
            },
            {
                "code": "bras-double", "cat": "monitor-arms", "target": 100,
                "bs": [
                    "https://www.amazon.es/gp/bestsellers/computers/26957186031",
                ],
                "nr": [],
                "search": [
                    "brazo doble monitor escritorio",
                    "soporte doble monitor dos pantallas brazo",
                    "dual monitor arm escritorio",
                ],
            },
        ],
    },
    # ── PC portables gaming ───────────────────────────────────────────────────
    {
        "section": "laptops",
        "title": "PC portables gaming",
        "submenus": [
            {
                "code": "portable-msi", "cat": "laptops", "target": 50,
                "bs": [
                    "https://www.amazon.es/gp/bestsellers/computers/938008031",
                ],
                "nr": [],
                "search": [
                    "portatil gaming msi rtx",
                    "msi gaming laptop rtx",
                    "msi katana",
                    "msi raider",
                    "msi vector",
                    "msi stealth rtx",
                ],
            },
            {
                "code": "portable-acer", "cat": "laptops", "target": 50,
                "bs": [], "nr": [],
                "search": [
                    "portatil gaming acer nitro",
                    "acer nitro 5 rtx",
                    "acer aspire gaming rtx",
                    "acer nitro gaming laptop",
                ],
            },
            {
                "code": "portable-predator", "cat": "laptops", "target": 50,
                "bs": [], "nr": [],
                "search": [
                    "portatil gaming acer predator helios",
                    "predator helios rtx",
                    "acer predator triton rtx",
                    "acer predator gaming laptop",
                ],
            },
            {
                "code": "portable-hp-victus", "cat": "laptops", "target": 50,
                "bs": [], "nr": [],
                "search": [
                    "portatil gaming hp victus rtx",
                    "hp victus gaming laptop",
                    "hp victus 15 rtx",
                    "hp victus 16 rtx",
                ],
            },
            {
                "code": "portable-hp-omen", "cat": "laptops", "target": 50,
                "bs": [], "nr": [],
                "search": [
                    "portatil gaming hp omen rtx",
                    "hp omen gaming laptop",
                    "hp omen 16 rtx",
                    "hp omen 17 rtx",
                ],
            },
            {
                "code": "portable-alienware", "cat": "laptops", "target": 50,
                "bs": [], "nr": [],
                "search": [
                    "portatil gaming alienware rtx",
                    "alienware m16 rtx",
                    "alienware x16 rtx",
                    "alienware m18 rtx",
                    "dell alienware gaming laptop",
                ],
            },
            {
                "code": "portable-razer", "cat": "laptops", "target": 50,
                "bs": [], "nr": [],
                "search": [
                    "portatil gaming razer blade rtx",
                    "razer blade 15 rtx",
                    "razer blade 16 rtx",
                    "razer blade 18 rtx",
                ],
            },
            {
                "code": "portable-asus", "cat": "laptops", "target": 50,
                "bs": [], "nr": [],
                "search": [
                    "portatil gaming asus rog rtx",
                    "asus tuf gaming rtx laptop",
                    "asus rog strix rtx",
                    "asus rog zephyrus rtx",
                    "asus rog gaming laptop",
                ],
            },
            {
                "code": "portable-lenovo", "cat": "laptops", "target": 50,
                "bs": [], "nr": [],
                "search": [
                    "portatil gaming lenovo legion rtx",
                    "lenovo loq gaming rtx",
                    "lenovo legion 5 rtx",
                    "lenovo legion 7 rtx",
                    "lenovo legion gaming laptop",
                ],
            },
            {
                "code": "portable-autres", "cat": "laptops", "target": 200,
                "bs": [
                    "https://www.amazon.es/gp/bestsellers/computers/938008031",
                ],
                "nr": [
                    "https://www.amazon.es/gp/new-releases/computers/938008031",
                ],
                "search": [
                    "portatil gaming gigabyte aorus rtx",
                    "portatil gaming dell g rtx",
                    "medion erazer gaming laptop rtx",
                    "samsung galaxy book pro gaming rtx",
                    "portatil gaming rtx 5050",
                    "portatil gaming rtx 5060",
                    "portatil gaming rtx 5070",
                    "portatil gaming rtx 5080",
                    "portatil gaming rtx 5090",
                    "portatil gaming 144hz rtx",
                    "portatil gaming 240hz rtx",
                    "portatil gaming 15 pulgadas rtx",
                    "portatil gaming 16 pulgadas rtx",
                    "portatil gaming 17 pulgadas rtx",
                    "portatil gaming 18 pulgadas rtx",
                ],
            },
        ],
    },
    # ── PC gaming montés ──────────────────────────────────────────────────────
    {
        "section": "gaming-pc",
        "title": "PC gaming montés",
        "submenus": [
            {
                "code": "pc-best-sellers", "cat": "gaming-pc", "target": 100,
                "bs": [
                    "https://www.amazon.es/gp/bestsellers/computers/937994031",
                    "https://www.amazon.es/gp/bestsellers/computers/13829965031",
                ],
                "nr": [
                    "https://www.amazon.es/gp/new-releases/computers/937994031",
                ],
                "search": [
                    "pc gaming sobremesa",
                    "ordenador gaming sobremesa rtx",
                    "torre gaming pc rtx",
                ],
            },
            {
                "code": "pc-rtx-50", "cat": "gaming-pc", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "pc gaming rtx 5060",
                    "pc gaming rtx 5070",
                    "pc gaming rtx 5080",
                    "pc gaming rtx 5090",
                    "torre gaming rtx 50",
                    "ordenador gaming rtx 5060 ti",
                ],
            },
            {
                "code": "pc-rx-9000", "cat": "gaming-pc", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "pc gaming rx 9070",
                    "pc gaming rx 9080",
                    "pc gaming radeon rx 9000",
                    "torre gaming rx 9070 xt",
                    "ordenador gaming amd rx 9000",
                ],
            },
        ],
    },
    # ── Consoles et VR ────────────────────────────────────────────────────────
    {
        "section": "consoles-vr",
        "title": "Consoles et VR",
        "submenus": [
            {
                "code": "console-ps5", "cat": "playstation", "target": 60,
                "bs": [
                    "https://www.amazon.es/gp/bestsellers/videogames/20938002031",
                    "https://www.amazon.es/gp/bestsellers/videogames/20937987031",
                ],
                "nr": [
                    "https://www.amazon.es/gp/new-releases/videogames/20938002031",
                ],
                "search": [
                    "consola ps5 playstation 5",
                    "playstation 5 pro slim",
                    "ps5 pack consola",
                ],
            },
            {
                "code": "console-ps4", "cat": "playstation", "target": 30,
                "bs": [
                    "https://www.amazon.es/gp/bestsellers/videogames/911697031",
                ],
                "nr": [],
                "search": [
                    "consola ps4 playstation 4",
                    "playstation 4 pro slim",
                    "ps4 pack consola",
                ],
            },
            {
                "code": "console-ps3", "cat": "playstation", "target": 15,
                "bs": [], "nr": [],
                "search": [
                    "consola ps3 playstation 3",
                    "ps3 recondicionada consola",
                    "playstation 3 slim reacondicionada",
                ],
            },
            {
                "code": "console-xbox", "cat": "xbox", "target": 45,
                "bs": [
                    "https://www.amazon.es/gp/bestsellers/videogames/13987125031",
                ],
                "nr": [
                    "https://www.amazon.es/gp/new-releases/videogames/13987125031",
                ],
                "search": [
                    "consola xbox series x",
                    "xbox series s consola",
                    "xbox one consola",
                    "pack xbox series",
                ],
            },
            {
                "code": "casques-vr", "cat": "vr-headsets", "target": 50,
                "bs": [
                    "https://www.amazon.es/gp/bestsellers/videogames/22649661031",
                    "https://www.amazon.es/gp/bestsellers/videogames/22649663031",
                ],
                "nr": [
                    "https://www.amazon.es/gp/new-releases/videogames/22649661031",
                ],
                "search": [
                    "meta quest 3 gafas vr",
                    "psvr2 playstation vr2",
                    "pico 4 gafas vr",
                    "cascos realidad virtual",
                    "accesorios meta quest 3",
                ],
            },
        ],
    },
    # ── Manettes ──────────────────────────────────────────────────────────────
    {
        "section": "controllers",
        "title": "Manettes et accessoires",
        "submenus": [
            {
                "code": "manettes-best-sellers", "cat": "controllers", "target": 100,
                "bs": [
                    "https://www.amazon.es/gp/bestsellers/videogames/911109031",
                ],
                "nr": [
                    "https://www.amazon.es/gp/new-releases/videogames/911109031",
                ],
                "search": [
                    "mando gaming pc",
                    "gamepad gaming inalambrico",
                ],
            },
            {
                "code": "manettes-ps5", "cat": "controllers", "target": 100,
                "bs": [
                    "https://www.amazon.es/gp/bestsellers/videogames/20937989031",
                ],
                "nr": [],
                "search": [
                    "mando ps5 dualsense",
                    "mando playstation 5",
                    "dualsense edge ps5",
                    "mando compatible ps5",
                ],
            },
            {
                "code": "manettes-xbox-series", "cat": "controllers", "target": 100,
                "bs": [
                    "https://www.amazon.es/gp/bestsellers/videogames/13987125031",
                ],
                "nr": [],
                "search": [
                    "mando xbox series x inalambrico",
                    "mando xbox series s",
                    "xbox elite controller series 2",
                    "mando compatible xbox series",
                ],
            },
            {
                "code": "manettes-palettes", "cat": "controllers", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "mando con paletas traseras ps5",
                    "mando paletas xbox",
                    "strike pack paletas mando",
                    "draw my pad paletas",
                    "mando botones traseros gaming",
                ],
            },
            {
                "code": "manettes-mobile", "cat": "controllers", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "mando gaming movil android ios",
                    "gamepad movil bluetooth gaming",
                    "gamesir movil mando",
                    "mando telescopico movil gaming",
                ],
            },
            {
                "code": "sticks-arcade", "cat": "controllers", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "arcade stick joystick gaming ps5 pc",
                    "fightstick arcade ps5",
                    "joystick arcade pc usb",
                    "palanca arcade gaming",
                ],
            },
            {
                "code": "grips-manettes", "cat": "controllers", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "grip mando ps5 agarre",
                    "carcasa grip mando xbox series",
                    "funda grip mando gaming antideslizante",
                    "grip tape mando ps5",
                ],
            },
            {
                "code": "strike-packs", "cat": "controllers", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "strike pack ps5",
                    "strike pack xbox",
                    "mod pack mando fps dominator",
                    "acoplamiento paletas mando ps5",
                ],
            },
            {
                "code": "stations-recharge", "cat": "controllers", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "estacion carga mando ps5 dualsense",
                    "base carga doble ps5 mandos",
                    "cargador mando xbox series",
                    "dock carga mandos gaming",
                ],
            },
            {
                "code": "accessoires-console", "cat": "console-accessories", "target": 100,
                "bs": [], "nr": [],
                "search": [
                    "accesorios consola ps5 soporte ventilador",
                    "funda ps5 consola",
                    "hub usb ps5 xbox",
                    "soporte vertical ps5",
                    "cubierta panel ps5",
                    "soporte xbox series x",
                    "accesorios consola xbox series",
                ],
            },
        ],
    },
]

# ── Règles de sous-menus (mot-clé → sous-menu) ───────────────────────────────
MENU_RULES: dict[str, tuple[str, ...]] = {
    # Écrans
    "ecrans-best-sellers":  ("monitor", "pantalla", "screen", "écran"),
    "ecrans-360hz":         ("360hz", "360 hz"),
    "ecrans-240hz":         ("240hz", "240 hz"),
    "ecrans-180hz":         ("180hz", "180 hz", "165hz", "165 hz", "144hz", "144 hz"),
    "ecrans-24":            ('24"', "24 pulgadas", "24''", "24pulgadas"),
    "ecrans-27":            ('27"', "27 pulgadas", "27''", "27pulgadas"),
    "ecrans-32":            ('32"', "32 pulgadas", "32''", "32pulgadas"),
    "ecrans-4k":            ("4k", "uhd", "3840x2160", "3840 x 2160"),
    "ecrans-2k":            ("2k", "qhd", "wqhd", "2560x1440", "2560 x 1440"),
    "ecrans-oled-ultrawide":("oled", "ultrawide", "ultra-wide", "21:9", "32:9", "curvo", "curvado", "curved"),
    # Supports d'écrans
    "bras-simple":  ("brazo", "bras", "soporte", "arm", "simple"),
    "bras-double":  ("doble", "dual", "dos monitor", "double", "2 monitor"),
    # Portables (marque dans le titre)
    "portable-msi":       ("msi",),
    "portable-acer":      ("acer nitro", "acer aspire"),
    "portable-predator":  ("predator",),
    "portable-hp-victus":  ("victus",),
    "portable-hp-omen":    ("omen",),
    "portable-alienware":  ("alienware",),
    "portable-razer":      ("razer blade",),
    "portable-asus":       ("rog ", " rog", "tuf gaming", "asus tuf"),
    "portable-lenovo":     ("legion", "loq gaming", "lenovo loq"),
    "portable-autres":     (),
    # PC gaming montés
    "pc-best-sellers":  ("pc gaming", "ordenador gaming", "torre gaming", "gaming pc"),
    "pc-rtx-50":        ("rtx 50", "rtx5050", "rtx5060", "rtx5070", "rtx5080", "rtx5090",
                         "rtx 5050", "rtx 5060", "rtx 5070", "rtx 5080", "rtx 5090"),
    "pc-rx-9000":       ("rx 9070", "rx 9080", "rx 9000", "radeon rx 90", "rx9070", "rx9080"),
    # Consoles et VR
    "console-ps5":  ("ps5", "playstation 5", "playstation5"),
    "console-ps4":  ("ps4", "playstation 4", "playstation4"),
    "console-ps3":  ("ps3", "playstation 3", "playstation3"),
    "console-xbox": ("xbox series", "xbox one", "xbox 360"),
    "casques-vr":   ("meta quest", "psvr", "ps vr", "pico 4", "pico4", "realidad virtual",
                     "vr ", " vr", "quest 3", "quest 2"),
    # Manettes
    "manettes-best-sellers":  ("mando", "gamepad", "joystick", "controlador"),
    "manettes-ps5":           ("ps5", "dualsense", "playstation 5"),
    "manettes-xbox-series":   ("xbox series", "xbox one", "elite controller"),
    "manettes-palettes":      ("paleta", "paletas", "botón trasero", "botones traseros",
                                "rear button", "back button", "strike pack", "draw my pad", "pdp"),
    "manettes-mobile":        ("móvil", "movil", "mobile", "android", "ios", "telescóp",
                                "telescop", "gamesir", "smartphone"),
    "sticks-arcade":          ("arcade stick", "fightstick", "palanca arcade", "joystick arcade"),
    "grips-manettes":         ("grip", "carcasa", "funda", "agarre", "antideslizante"),
    "strike-packs":           ("strike pack", "mod pack", "fps dominator", "acoplamiento"),
    "stations-recharge":      ("estación", "estacion", "cargador", "dock", "base carga",
                                "charging station", "charging dock"),
    "accessoires-console":    ("soporte", "ventilador", "funda", "cubierta", "hub usb",
                                "panel", "carcasa consola"),
}

# ── Category gate ─────────────────────────────────────────────────────────────
CATEGORY_GATE: dict[str, tuple[tuple[str, ...], tuple[str, ...]]] = {
    "monitors": (
        ("monitor", "pantalla", "screen"),
        ("ratón", "raton", "teclado", "alfombrilla", "auricular", "silla", "mesa",
         "portátil", "portatil", "impresora", "tablet"),
    ),
    "monitor-arms": (
        ("brazo", "soporte", "arm", "bras", "stand"),
        ("televisor", "tv ", " tv", "altavoz", "speaker", "auricular"),
    ),
    "laptops": (
        ("portátil", "portatil", "laptop", "notebook"),
        ("impresora", "tablet", "teclado inalámbrico", "mochila", "funda portatil sin"),
    ),
    "gaming-pc": (
        ("gaming", "juegos", "rtx", "rx ", " rx", "ordenador", "pc ", " pc"),
        ("portátil", "portatil", "laptop", "tablet", "monitor", "impresora"),
    ),
    "playstation": (
        ("ps5", "ps4", "ps3", "playstation"),
        (),
    ),
    "xbox": (
        ("xbox",),
        (),
    ),
    "vr-headsets": (
        ("vr", "realidad virtual", "meta quest", "psvr", "pico"),
        ("teclado", "ratón", "alfombrilla"),
    ),
    "controllers": (
        ("mando", "gamepad", "joystick", "controlador", "dualsense", "dualshock"),
        ("consola", "ps5 consola", "xbox series x consola"),
    ),
    "console-accessories": (
        (),
        ("mando", "gamepad", "juego físico", "juego digital"),
    ),
}


def passes_category_gate(cat: str, title: str) -> bool:
    gate = CATEGORY_GATE.get(cat)
    if not gate:
        return True
    require, deny = gate
    t = (title or "").casefold()
    if require and not any(k in t for k in require):
        return False
    return not any(k in t for k in deny)


# ── Règles spécifiques ────────────────────────────────────────────────────────

def _hz_in_text(text: str, target_hz: int) -> bool:
    """True si le texte annonce au moins target_hz Hz (via un nombre ≥ target_hz Hz)."""
    for m in re.finditer(r"(\d{2,4})\s*hz", text, re.IGNORECASE):
        if int(m.group(1)) >= target_hz:
            return True
    return False


def _screen_inches(text: str) -> list[float]:
    """Toutes les tailles en pouces trouvées dans le texte."""
    sizes = []
    for m in re.finditer(r'(\d{1,2}(?:[.,]\d)?)\s*(?:"|pulgadas|\'\')', text, re.IGNORECASE):
        try:
            sizes.append(float(m.group(1).replace(",", ".")))
        except ValueError:
            pass
    return sizes


def _has_dedicated_gpu(title: str, puces: str) -> bool:
    """Un portable ne compte que s'il a une carte graphique dédiée."""
    text = f"{title} {puces}".casefold()
    return bool(re.search(
        r"\b(rtx|gtx|rx\s?\d{4}|radeon\s*rx|geforce|nvidia|arc\s+a\d|intel\s+arc)",
        text,
    ))


def fits_submenu(code: str, cat: str, rec: dict[str, str]) -> bool:
    title = rec.get("titre", "").casefold()
    puces = rec.get("puces", "").casefold()
    text = f"{title} {puces}"

    if not passes_category_gate(cat, rec.get("titre", "")):
        return False

    # Portables : seulement ceux avec GPU dédié
    if cat == "laptops" and not _has_dedicated_gpu(title, puces):
        return False

    # Règles par fréquence d'écran
    if code == "ecrans-360hz":
        return _hz_in_text(text, 360)
    if code == "ecrans-240hz":
        return _hz_in_text(text, 240)
    if code == "ecrans-180hz":
        return _hz_in_text(text, 144)

    # Règles par taille d'écran
    if code in ("ecrans-24", "ecrans-27", "ecrans-32"):
        target_inch = int(code.split("-")[1])
        sizes = _screen_inches(text)
        return any(abs(s - target_inch) <= 0.5 for s in sizes)

    # Règles mots-clés génériques
    kws = MENU_RULES.get(code)
    if not kws:
        return True  # pas de filtre = tout passe
    if code == "portable-autres":
        # portable-autres = portables avec GPU dédié pas déjà classés dans une marque
        return True
    return any(kw in text for kw in kws)


def matching_menus_for_record(cat: str, rec: dict[str, str], primary_menu: str) -> list[str]:
    menus = [primary_menu]
    cat_codes = [
        sm["code"]
        for sec in SECTIONS
        for sm in sec["submenus"]
        if sm["cat"] == cat
    ]
    for code in cat_codes:
        if code == primary_menu:
            continue
        if fits_submenu(code, cat, rec):
            menus.append(code)
    return list(dict.fromkeys(menus))


# ── CSV helpers ───────────────────────────────────────────────────────────────

def load_csv(path: Path) -> list[dict[str, str]]:
    if not path.exists():
        return []
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f, delimiter=";"))


def save_csv(path: Path, rows: list[dict[str, str]]) -> None:
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cb.CSV_FIELDS, delimiter=";")
        w.writeheader()
        for r in rows:
            w.writerow({k: r.get(k, "") for k in cb.CSV_FIELDS})


def parse_menus(source_str: str) -> list[str]:
    m = re.search(r"menu=([^|]+)", source_str or "")
    if not m:
        return []
    return [x.strip() for x in m.group(1).split(",") if x.strip()]


def format_source(menus: list[str], rank: int | str) -> str:
    return f"menu={','.join(dict.fromkeys(menus))}|rang={rank}"


def ok_count_for(rows: list[dict[str, str]], code: str) -> int:
    return sum(
        1 for r in rows
        if r.get("statut") == "ok" and code in parse_menus(r.get("source", ""))
    )


# ── Collecte de recherche ─────────────────────────────────────────────────────

def collect_search_asins(page: Page, query: str, max_pages: int = 3) -> list[tuple[str, int]]:
    results: list[tuple[str, int]] = []
    seen: set[str] = set()
    rank = 0
    for pg in range(1, max_pages + 1):
        url = f"https://www.amazon.es/s?k={quote_plus(query)}&page={pg}"
        for attempt in range(2):
            page.goto(url, wait_until="domcontentloaded", timeout=45000)
            cb.dismiss_cookie_banner(page)
            page.wait_for_timeout(1200)
            if cb.is_captcha(page):
                cb.safe_print(f"    CAPTCHA search {url} — pause 60s")
                time.sleep(60)
                continue
            break
        items = page.locator(
            'div[data-component-type="s-search-result"][data-asin]'
        ).evaluate_all("els => els.map(e => e.getAttribute('data-asin') || '')")
        for asin in items:
            asin = asin.strip()
            if len(asin) == 10 and asin not in seen:
                seen.add(asin)
                rank += 1
                results.append((asin, rank))
        time.sleep(random.uniform(1.5, 2.5))
    return results


# ── Progression et rapport ────────────────────────────────────────────────────

def update_progress(menu_meta: dict[str, dict[str, Any]], rows: list[dict[str, str]], complete: bool = False) -> None:
    ok_counts: Counter[str] = Counter()
    ign_reasons: dict[str, Counter[str]] = {}
    for r in rows:
        for m in parse_menus(r.get("source", "")):
            if r.get("statut") == "ok":
                ok_counts[m] += 1
            elif r.get("statut") == "ignore":
                ign_reasons.setdefault(m, Counter())[r.get("erreur", "ignoré")] += 1

    lines = [
        "# Progression — Mission Gaming Copilot",
        "",
        f"État : {'terminé' if complete else 'en cours'}. Destination : Madrid 28001.",
        "",
        "| Rayon | Sous-menu | Fiches ok / Objectif | Statut | Ignorées |",
        "|---|---|---:|---|---|",
    ]
    for sec in SECTIONS:
        for sm in sec["submenus"]:
            code = sm["code"]
            ok_n = ok_counts[code]
            target = sm["target"]
            meta = menu_meta.get(code, {})
            status = meta.get("status") or ("terminé" if ok_n >= target else "en attente")
            reasons = ign_reasons.get(code, Counter())
            ign_str = (
                f"{sum(reasons.values())} (" +
                "; ".join(f"{k}: {v}" for k, v in reasons.items()) +
                ")" if reasons else "0"
            )
            lines.append(f"| `{sm['cat']}` | `{code}` | {ok_n} / {target} | {status} | {ign_str} |")
    lines.append("")
    if complete:
        lines.append("Mission terminée")
    PROGRESS_FILE.write_text("\n".join(lines), encoding="utf-8")


def write_report(menu_meta: dict[str, dict[str, Any]], rows: list[dict[str, str]]) -> None:
    ok_counts: Counter[str] = Counter()
    ign_reasons: dict[str, Counter[str]] = {}
    for r in rows:
        for m in parse_menus(r.get("source", "")):
            if r.get("statut") == "ok":
                ok_counts[m] += 1
            elif r.get("statut") == "ignore":
                ign_reasons.setdefault(m, Counter())[r.get("erreur", "ignoré")] += 1

    lines = [
        "# Rapport — Mission Gaming Copilot",
        "",
        f"- Total fiches ok : {sum(1 for r in rows if r['statut'] == 'ok')}",
        "",
        "| Rayon | Sous-menu | ok | Objectif | Statut | Ignorés |",
        "|---|---|---:|---:|---|---|",
    ]
    for sec in SECTIONS:
        for sm in sec["submenus"]:
            code = sm["code"]
            ok_n = ok_counts[code]
            target = sm["target"]
            meta = menu_meta.get(code, {})
            status = meta.get("status") or ("terminé" if ok_n >= target else "épuisé")
            reasons = ign_reasons.get(code, Counter())
            ign_str = (
                f"{sum(reasons.values())} (" +
                "; ".join(f"{k}: {v}" for k, v in reasons.items()) +
                ")" if reasons else "0"
            )
            lines.append(f"| `{sm['cat']}` | `{code}` | {ok_n} | {target} | {status} | {ign_str} |")
    lines.append("")
    REPORT_FILE.write_text("\n".join(lines), encoding="utf-8")


# ── Fusion CSV (safe multi-process) ──────────────────────────────────────────
DROPPED: set[str] = set()


def merge_and_save(rows: list[dict[str, str]], by_asin: dict[str, int]) -> None:
    known = {r.get("asin", "").strip() for r in rows}
    disk = load_csv(OUTPUT_CSV)
    added = 0
    for r in disk:
        asin = r.get("asin", "").strip()
        if not asin or asin in known or asin in DROPPED or r.get("statut") in ("captcha", "erreur"):
            continue
        rows.append(r)
        known.add(asin)
        added += 1
    if added:
        reindex(rows, by_asin)
    save_csv(OUTPUT_CSV, rows)


def reindex(rows: list[dict[str, str]], by_asin: dict[str, int]) -> None:
    by_asin.clear()
    for i, r in enumerate(rows):
        asin = r.get("asin", "").strip()
        if asin:
            by_asin[asin] = i


def repair_specs(rows: list[dict[str, str]]) -> None:
    fixed = 0
    for r in rows:
        try:
            specs = json.loads(r.get("caracteristiques") or "[]")
        except json.JSONDecodeError:
            continue
        if not specs or sum(x.get("libelle") == x.get("valeur") for x in specs) <= len(specs) / 2:
            continue
        html_path = HERE / "html" / f"{r.get('asin', '').strip()}.html"
        if not html_path.exists():
            continue
        soup = BeautifulSoup(html_path.read_text(encoding="utf-8", errors="ignore"), "html.parser")
        new_specs = cb.extract_specifications(soup)
        if new_specs:
            r["caracteristiques"] = cb.json_cell(new_specs)
            fixed += 1
    if fixed:
        log(f"Fiches techniques réparées : {fixed}")


# ── Runner autonome ───────────────────────────────────────────────────────────
QC_WINDOW = 25
QC_MAX_BAD_RATIO = 0.20
QC_MAX_TRIPS = 3
MAX_CONSECUTIVE_CAPTCHA = 3


class RestartSession(Exception):
    pass


def log(msg: str) -> None:
    cb.safe_print(f"[{time.strftime('%H:%M:%S')}] {msg}")


def load_state() -> dict[str, Any]:
    if STATE_FILE.exists():
        try:
            s = json.loads(STATE_FILE.read_text(encoding="utf-8"))
            s.setdefault("menu_meta", {})
            s.setdefault("qc_trips", {})
            return s
        except json.JSONDecodeError:
            pass
    return {"menu_meta": {}, "qc_trips": {}}


def save_state(state: dict[str, Any]) -> None:
    STATE_FILE.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")


def add_sources(meta: dict[str, Any], labels: list[str]) -> None:
    previous = [s for s in (meta.get("sources") or "").split(", ") if s and s != "—"]
    meta["sources"] = ", ".join(dict.fromkeys(previous + labels)) or "—"


def open_session(pw: Any, args: argparse.Namespace):
    browser = pw.firefox.launch(headless=args.headless)
    ctx = browser.new_context(locale="es-ES", viewport={"width": 1365, "height": 900})
    page = ctx.new_page()
    page.goto("https://www.amazon.es/dp/B0FL7J1HCH", wait_until="domcontentloaded", timeout=45000)
    cb.dismiss_cookie_banner(page)
    if cb.is_captcha(page):
        ctx.close()
        browser.close()
        raise RestartSession("CAPTCHA dès l'ouverture — nouvelle tentative dans la pause")
    cb.set_delivery_postal_code(page, args.postal_code)
    return browser, ctx, page


def run_submenu(
    page: Page,
    sm: dict[str, Any],
    rows: list[dict[str, str]],
    by_asin: dict[str, int],
    state: dict[str, Any],
    counters: dict[str, int],
) -> None:
    code, cat, target = sm["code"], sm["cat"], sm["target"]
    meta = state["menu_meta"].setdefault(code, {})

    # Relire l'autre agent avant chaque sous-menu (anti-doublon inter-dossiers)
    antigravity_asins: set[str] = {
        r["asin"].strip() for r in load_csv(COPILOT_CSV) if r.get("asin", "").strip()
    }

    # Ranger les fiches existantes de la bonne catégorie dans ce sous-menu
    for r in rows:
        if r.get("categorie") == cat and r.get("statut") == "ok":
            menus = parse_menus(r.get("source", ""))
            if code not in menus and fits_submenu(code, cat, r):
                menus.append(code)
                r["source"] = format_source(menus, r.get("rang", "0"))
            # Retirer si les règles montrent que le sous-menu ne correspond plus
            elif code in menus and not fits_submenu(code, cat, r):
                menus.remove(code)
                r["source"] = format_source(menus, r.get("rang", "0"))

    ok_count = ok_count_for(rows, code)
    if ok_count >= target:
        log(f"--- {code}: déjà {ok_count}/{target} ok ---")
        meta["status"] = "terminé"
        meta.setdefault("sources", "fiches existantes")
        return

    log(f"--- Sous-menu `{code}` ({cat}) : {ok_count}/{target} ---")
    used_sources: list[str] = []
    seen_parents: set[str] = set()
    window: list[tuple[dict[str, str], bool]] = []
    consecutive_captcha = 0

    def iter_batches():
        for url in sm["bs"]:
            cands = cb.collect_bestseller_asins(page, url)
            yield f"BestSellers({url.split('/')[-1]})", [(a, i + 1) for i, (a, _) in enumerate(cands)]
        for url in sm["nr"]:
            cands = cb.collect_bestseller_asins(page, url)
            yield f"NewReleases({url.split('/')[-1]})", [(a, i + 1) for i, (a, _) in enumerate(cands)]
        for q in sm["search"]:
            yield f"Search({q})", collect_search_asins(page, q, max_pages=3)

    try:
        for src_label, cands in iter_batches():
            if ok_count >= target:
                break
            used_sources.append(src_label)
            log(f"  Source {src_label}: {len(cands)} candidats")
            if not cands and cb.is_captcha(page):
                raise RestartSession(f"CAPTCHA sur la source {src_label}")

            for asin, rank in cands:
                if ok_count >= target:
                    break
                if asin in antigravity_asins:
                    continue  # déjà chez l'autre agent
                if asin in by_asin:
                    existing = rows[by_asin[asin]]
                    if existing.get("categorie") == cat and existing.get("statut") == "ok":
                        menus = parse_menus(existing.get("source", ""))
                        if code not in menus and fits_submenu(code, cat, existing):
                            menus.append(code)
                            existing["source"] = format_source(menus, existing.get("rang", rank))
                            ok_count += 1
                    continue

                counters["processed"] += 1
                log(f"  [{code} | {ok_count}/{target}] {asin} (rang {rank})")
                rec, parent = cb.collect_one_product(page, asin, cat, rank, seen_parents)

                bad = False
                if rec["statut"] == "ok":
                    if not fits_submenu(code, cat, rec):
                        rec["statut"] = "ignore"
                        rec["erreur"] = f"Exclu : hors sujet pour {code}"
                        rec["source"] = format_source([code], rank)
                    else:
                        seen_parents.add(parent)
                        rec["source"] = format_source(
                            matching_menus_for_record(cat, rec, code), rank
                        )
                        ok_count += 1
                elif rec["statut"] == "ignore":
                    rec["source"] = format_source([code], rank)
                    bad = not rec.get("prix", "").strip()
                else:
                    rec["source"] = format_source([code], rank)
                    bad = True

                consecutive_captcha = consecutive_captcha + 1 if rec["statut"] == "captcha" else 0
                rows.append(rec)
                by_asin[asin] = len(rows) - 1
                window.append((rec, bad))

                if counters["processed"] % 10 == 0:
                    merge_and_save(rows, by_asin)

                log(f"    -> {rec['statut']} | {rec['titre'][:60]} | {rec['source']} | {rec['erreur']}")

                if consecutive_captcha >= MAX_CONSECUTIVE_CAPTCHA:
                    DROPPED.update(r.get("asin", "") for r, _ in window if r.get("statut") == "captcha")
                    drop = {id(r) for r, _ in window if r.get("statut") == "captcha"}
                    rows[:] = [r for r in rows if id(r) not in drop]
                    reindex(rows, by_asin)
                    raise RestartSession(f"{consecutive_captcha} CAPTCHA consécutifs sur {code}")

                if len(window) >= QC_WINDOW:
                    bad_count = sum(1 for _, b in window if b)
                    if bad_count / len(window) > QC_MAX_BAD_RATIO:
                        DROPPED.update(r.get("asin", "") for r, b in window if b)
                        drop = {id(r) for r, b in window if b}
                        rows[:] = [r for r in rows if id(r) not in drop]
                        reindex(rows, by_asin)
                        trips = state["qc_trips"].get(code, 0) + 1
                        state["qc_trips"][code] = trips
                        DIAG_FILE.parent.mkdir(exist_ok=True)
                        DIAG_FILE.write_text(
                            f"# QC ({code}) — {time.strftime('%Y-%m-%d %H:%M')}\n\n"
                            f"{bad_count}/{len(window)} erreurs (arrêt n°{trips}).\n",
                            encoding="utf-8",
                        )
                        raise RestartSession(f"contrôle qualité {code}: {bad_count}/{len(window)}")
                    window.clear()

                time.sleep(random.uniform(3.0, 7.0))
                if counters["processed"] % 50 == 0:
                    log("  Pause 2 min (50 fiches)...")
                    time.sleep(120)
    finally:
        add_sources(meta, used_sources)

    meta["status"] = (
        "terminé" if ok_count >= target
        else f"épuisé ({ok_count}/{target} après toutes les sources)"
    )


def run_all(page: Page, rows, by_asin, state, counters, args: argparse.Namespace) -> None:
    skip_secs = {x.strip() for x in args.exclure.split(",") if x.strip()}
    for sec in SECTIONS:
        if args.section and sec["section"] != args.section:
            continue
        if sec["section"] in skip_secs:
            continue
        log(f"================ {sec['title']} ================")
        for sm in sec["submenus"]:
            code = sm["code"]
            meta = state["menu_meta"].setdefault(code, {})
            status = meta.get("status", "")
            if status.startswith("épuisé") or status.startswith("erreur"):
                log(f"--- {code}: {status} (passer --reessayer-epuises pour refaire) ---")
                continue
            if state["qc_trips"].get(code, 0) >= QC_MAX_TRIPS:
                meta["status"] = f"erreur : QC échoué {QC_MAX_TRIPS} fois"
                log(f"--- {code}: {meta['status']} ---")
                continue
            try:
                run_submenu(page, sm, rows, by_asin, state, counters)
            finally:
                merge_and_save(rows, by_asin)
                save_state(state)
                update_progress(state["menu_meta"], rows)


def all_done(rows: list[dict[str, str]], state: dict[str, Any]) -> bool:
    for sec in SECTIONS:
        for sm in sec["submenus"]:
            status = state["menu_meta"].get(sm["code"], {}).get("status", "")
            if ok_count_for(rows, sm["code"]) < sm["target"] and not status.startswith(("épuisé", "erreur")):
                return False
    return True


def notify_stop(message: str) -> None:
    try:
        import ctypes
        ctypes.windll.user32.MessageBoxW(0, message, "Collecte Gaming Copilot", 0x40000 | 0x1000 | 0x40)
    except Exception:
        pass


# ── Point d'entrée ────────────────────────────────────────────────────────────

def main() -> None:
    parser = argparse.ArgumentParser(
        description="Collecte Mission Gaming Copilot — dossier amazon-es-collecte/"
    )
    parser.add_argument("--postal-code", default="28001")
    parser.add_argument("--section", default="",
                        help="monitors|monitor-arms|laptops|gaming-pc|consoles-vr|controllers")
    parser.add_argument("--exclure", default="",
                        help="Sections à sauter (virgule-séparées)")
    parser.add_argument("--headless", action="store_true")
    parser.add_argument("--pause-qc", type=int, default=900,
                        help="Pause en secondes après CAPTCHA / contrôle qualité (défaut 15 min)")
    parser.add_argument("--max-reprises", type=int, default=40)
    parser.add_argument("--reessayer-epuises", action="store_true",
                        help="Refaire les sous-menus épuisés ou en erreur")
    args = parser.parse_args()

    rows = load_csv(OUTPUT_CSV)
    DROPPED.update(r.get("asin", "").strip() for r in rows if r.get("statut") in ("captcha", "erreur"))
    rows = [r for r in rows if r.get("statut") not in ("captcha", "erreur")]
    by_asin: dict[str, int] = {}
    reindex(rows, by_asin)
    repair_specs(rows)

    state = load_state()
    if args.reessayer_epuises:
        for code, meta in state["menu_meta"].items():
            if meta.get("status", "").startswith(("épuisé", "erreur")):
                meta.pop("status", None)
        state["qc_trips"] = {}

    counters = {"processed": 0}
    restarts = 0
    stop = False
    log(f"Départ Copilot : {sum(1 for r in rows if r.get('statut') == 'ok')} fiches ok déjà présentes.")

    with sync_playwright() as pw:
        while not stop:
            pause: int | None = None
            browser = ctx = None
            try:
                browser, ctx, page = open_session(pw, args)
                run_all(page, rows, by_asin, state, counters, args)
                stop = True  # terminé normalement
            except KeyboardInterrupt:
                log("Arrêt demandé (Ctrl+C).")
                stop = True
            except RestartSession as reason:
                log(f"Pause : {reason}")
                pause = args.pause_qc
            except Exception as error:
                import traceback
                ERROR_LOG.parent.mkdir(exist_ok=True)
                with ERROR_LOG.open("a", encoding="utf-8") as f:
                    f.write(f"\n=== {time.strftime('%Y-%m-%d %H:%M:%S')} ===\n{traceback.format_exc()}")
                log(f"Erreur inattendue ({type(error).__name__}: {error}) — détail dans debug/erreurs_gaming.log")
                pause = 120
            finally:
                merge_and_save(rows, by_asin)
                save_state(state)
                for closable in (ctx, browser):
                    try:
                        if closable:
                            closable.close()
                    except Exception:
                        pass

            if stop or pause is None:
                break
            restarts += 1
            if restarts > args.max_reprises:
                log(f"Trop de redémarrages ({args.max_reprises}) — arrêt.")
                break
            log(f"Reprise n°{restarts} dans {pause // 60} min {pause % 60} s...")
            try:
                time.sleep(pause)
            except KeyboardInterrupt:
                log("Arrêt pendant la pause.")
                break

    complete = not args.section and not args.exclure and all_done(rows, state)
    update_progress(state["menu_meta"], rows, complete=complete)
    write_report(state["menu_meta"], rows)
    log("Mission Copilot terminée." if complete else "Collecte arrêtée — relancer pour reprendre.")


if __name__ == "__main__":
    try:
        main()
        progress = PROGRESS_FILE.read_text(encoding="utf-8") if PROGRESS_FILE.exists() else ""
        if "Mission Copilot terminée" in progress:
            notify_stop("Collecte Gaming Copilot terminée. Voir rapport_gaming.md.")
        else:
            notify_stop("Collecte Gaming Copilot arrêtée.\nRelancer lancer-collecte-copilot.bat pour reprendre.")
    except BaseException as error:
        notify_stop(
            f"Collecte Gaming Copilot a planté : {type(error).__name__}: {error}\n"
            "Relancer lancer-collecte-copilot.bat pour reprendre."
        )
        raise
