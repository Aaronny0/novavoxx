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
import regles_souris as rs

OUTPUT_CSV = HERE / "fiches.csv"
COPILOT_CSV = HERE.parent / "amazon-es-collecte" / "fiches.csv"
PROGRESS_FILE = HERE / "progression.md"
REPORT_FILE = HERE / "rapport.md"

# ── Submenu definitions in exact requested order ──────────────────────────────
SECTIONS: list[dict[str, Any]] = [
    {
        "section": "keyboards",
        "title": "Claviers et accessoires",
        "min_cat_ok": {"keyboards": 200},
        "submenus": [
            {"code": "claviers-best-sellers", "cat": "keyboards", "target": 50,
             "bs": ["https://www.amazon.es/gp/bestsellers/computers/911112031", "https://www.amazon.es/gp/bestsellers/computers/937892031"],
             "nr": ["https://www.amazon.es/gp/new-releases/computers/911112031", "https://www.amazon.es/gp/new-releases/computers/937892031"],
             "search": ["teclado gaming", "teclado mecanico gaming"]},
            {"code": "claviers-magnetiques", "cat": "keyboards", "target": 50,
             "bs": [], "nr": [],
             "search": ["teclado magnetico gaming", "teclado hall effect rapid trigger", "wooting teclado", "keychron he teclado", "mchose ace teclado", "monsgeek magnetico"]},
            {"code": "claviers-mecaniques", "cat": "keyboards", "target": 50,
             "bs": ["https://www.amazon.es/gp/bestsellers/computers/911112031"],
             "nr": ["https://www.amazon.es/gp/new-releases/computers/911112031"],
             "search": ["teclado mecanico gaming", "keychron teclado mecanico", "royal kludge teclado", "razer teclado mecanico", "steelseries apex"]},
            {"code": "claviers-sans-fil", "cat": "keyboards", "target": 50,
             "bs": [], "nr": [],
             "search": ["teclado mecanico inalambrico gaming", "teclado wireless gaming", "keychron inalambrico", "royal kludge inalambrico"]},
            {"code": "claviers-blancs", "cat": "keyboards", "target": 50,
             "bs": [], "nr": [],
             "search": ["teclado mecanico blanco gaming", "teclado gaming blanco"]},
            {"code": "barebones", "cat": "keyboards", "target": 50,
             "bs": [], "nr": [],
             "search": ["teclado barebone custom", "kit teclado mecanico barebone", "monsgeek barebone", "keychron barebone"]},
            {"code": "claviers-iso-fr", "cat": "keyboards", "target": 50,
             "bs": [], "nr": [],
             "search": ["teclado azerty frances", "teclado mecanico azerty", "teclado iso fr"]},
            {"code": "claviers-65", "cat": "keyboards", "target": 50,
             "bs": [], "nr": [],
             "search": ["teclado mecanico 65%", "teclado 65 gaming"]},
            {"code": "claviers-75", "cat": "keyboards", "target": 50,
             "bs": [], "nr": [],
             "search": ["teclado mecanico 75%", "teclado 75 gaming"]},
            {"code": "claviers-tkl", "cat": "keyboards", "target": 50,
             "bs": [], "nr": [],
             "search": ["teclado mecanico tkl", "teclado tenkeyless gaming"]},
            {"code": "claviers-fullsize", "cat": "keyboards", "target": 50,
             "bs": [], "nr": [],
             "search": ["teclado mecanico 100% completo", "teclado gaming con teclado numerico"]},
            {"code": "paves-numeriques", "cat": "keyboards", "target": 50,
             "bs": ["https://www.amazon.es/gp/bestsellers/computers/937893031"],
             "nr": ["https://www.amazon.es/gp/new-releases/computers/937893031"],
             "search": ["teclado numerico mecanico", "numpad mecanico gaming"]},
            {"code": "claviers-low-profile", "cat": "keyboards", "target": 50,
             "bs": [], "nr": [],
             "search": ["teclado mecanico low profile", "teclado perfil bajo mecanico"]},
            {"code": "keycaps", "cat": "keyboard-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["keycaps pbt teclado mecanico", "teclas pbt personalizadas"]},
            {"code": "switches", "cat": "keyboard-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["switches teclado mecanico", "interruptores teclado mecanico gateron kailh"]},
            {"code": "pieces-clavier", "cat": "keyboard-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["estabilizadores teclado mecanico", "espuma placa pcb teclado mecanico"]},
            {"code": "outils-clavier", "cat": "keyboard-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["extractor keycaps switches teclado", "kit lubricacion switches teclado"]},
            {"code": "grips-clavier", "cat": "keyboard-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["cinta agarre teclado gaming", "grip tape teclado"]},
            {"code": "repose-poignets-clavier", "cat": "keyboard-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["reposamuñecas teclado gaming", "reposamuñecas teclado mecanico"]},
            {"code": "cables-clavier", "cat": "keyboard-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["cable espiral teclado mecanico", "coiled cable aviador teclado"]},
        ],
    },
    {
        "section": "mice",
        "title": "Souris et accessoires",
        "min_cat_ok": {"mice": 200},
        "submenus": [
            {"code": "souris-best-sellers", "cat": "mice", "target": 50,
             "bs": ["https://www.amazon.es/gp/bestsellers/computers/911111031", "https://www.amazon.es/gp/bestsellers/computers/937890031"],
             "nr": ["https://www.amazon.es/gp/new-releases/computers/911111031", "https://www.amazon.es/gp/new-releases/computers/937890031"],
             "search": ["raton gaming"]},
            {"code": "souris-4k-8k", "cat": "mice", "target": 50,
             "bs": [], "nr": [],
             "search": ["raton gaming 8000hz 4000hz", "raton 8k polling rate", "pulsar raton", "lamzu raton", "razer viper 8k"]},
            {"code": "souris-sans-fil", "cat": "mice", "target": 50,
             "bs": [], "nr": [],
             "search": ["raton gaming inalambrico", "logitech g pro wireless", "razer wireless raton", "atk raton", "mchose raton"]},
            {"code": "souris-magnetiques", "cat": "mice", "target": 50,
             "bs": [], "nr": [],
             "search": ["raton gaming base carga magnetica", "raton carga magnetica gaming"]},
            {"code": "souris-ultra-legeres", "cat": "mice", "target": 50,
             "bs": [], "nr": [],
             "search": ["raton gaming ultraligero", "raton menos 50g gaming", "vxe r1", "pulsar x2"]},
            {"code": "souris-magnesium", "cat": "mice", "target": 50,
             "bs": [], "nr": [],
             "search": ["raton gaming magnesio", "wlmouse beast x", "raton aleacion magnesio"]},
            {"code": "souris-blanches", "cat": "mice", "target": 50,
             "bs": [], "nr": [],
             "search": ["raton gaming blanco", "raton inalambrico blanco gaming"]},
            {"code": "souris-symetriques", "cat": "mice", "target": 50,
             "bs": [], "nr": [],
             "search": ["raton gaming simetrico ambidiestro", "raton simetrico ligero"]},
            {"code": "souris-ergonomiques", "cat": "mice", "target": 50,
             "bs": [], "nr": [],
             "search": ["raton gaming ergonomico", "logitech g502", "razer deathadder"]},
            {"code": "souris-gaucher", "cat": "mice", "target": 50,
             "bs": [], "nr": [],
             "search": ["raton gaming zurdos", "raton ambidiestro zurdos"]},
            {"code": "souris-fingertip", "cat": "mice", "target": 50,
             "bs": [], "nr": [],
             "search": ["raton gaming fingertip", "raton compacto ligero gaming"]},
            {"code": "souris-claw-grip", "cat": "mice", "target": 50,
             "bs": [], "nr": [],
             "search": ["raton gaming claw grip", "lamzu atlantis", "pulsar x2h"]},
            {"code": "souris-mini", "cat": "mice", "target": 50,
             "bs": [], "nr": [],
             "search": ["raton gaming mini pequeño", "razer viper mini", "pulsar x2 mini"]},
            {"code": "dongles-souris", "cat": "mouse-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["dongle 4k 8k raton gaming", "receptor inalambrico raton gaming"]},
            {"code": "grips-souris", "cat": "mouse-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["grip tape raton gaming", "cinta antideslizante raton"]},
            {"code": "modding-souris", "cat": "mouse-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["microswitch raton gaming kailh", "encoder raton gaming"]},
            {"code": "repose-poignets-souris", "cat": "mouse-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["reposamuñecas raton gaming", "almohadilla muñeca raton"]},
            {"code": "mouse-bungees", "cat": "mouse-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["mouse bungee soporte cable raton"]},
            {"code": "patins-verre", "cat": "mouse-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["patines cristal vidrio raton gaming", "glass skates mouse"]},
            {"code": "patins-ptfe", "cat": "mouse-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["patines ptfe raton gaming", "mouse feet ptfe"]},
            {"code": "manchettes-gaming", "cat": "mouse-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["manguito brazo gaming", "gaming arm sleeve"]},
        ],
    },
    {
        "section": "mousepads",
        "title": "Tapis de souris",
        "min_cat_ok": {"mousepads": 200},
        "submenus": [
            {"code": "tapis-control", "cat": "mousepads", "target": 50,
             "bs": ["https://www.amazon.es/gp/bestsellers/computers/937818031"],
             "nr": ["https://www.amazon.es/gp/new-releases/computers/937818031"],
             "search": ["alfombrilla gaming control", "alfombrilla raton tela control"]},
            {"code": "tapis-speed", "cat": "mousepads", "target": 50,
             "bs": [], "nr": [],
             "search": ["alfombrilla gaming speed rapida", "alfombrilla raton velocidad"]},
            {"code": "tapis-xl-xxl", "cat": "mousepads", "target": 50,
             "bs": ["https://www.amazon.es/gp/bestsellers/computers/937818031"],
             "nr": [],
             "search": ["alfombrilla gaming xxl xl grande", "alfombrilla escritorio grande"]},
            {"code": "tapis-verre-hybride", "cat": "mousepads", "target": 50,
             "bs": [], "nr": [],
             "search": ["alfombrilla cristal vidrio gaming", "alfombrilla hibrida cordura gaming"]},
        ],
    },
    {
        "section": "streaming",
        "title": "Streaming",
        "min_cat_ok": {},
        "submenus": [
            {"code": "streaming-best-sellers", "cat": "streaming", "target": 50,
             "bs": ["https://www.amazon.es/gp/bestsellers/computers/938011031", "https://www.amazon.es/gp/bestsellers/computers/938013031"],
             "nr": ["https://www.amazon.es/gp/new-releases/computers/938011031"],
             "search": ["elgato streaming", "kit streaming gaming"]},
            {"code": "webcams", "cat": "streaming", "target": 50,
             "bs": ["https://www.amazon.es/gp/bestsellers/computers/938011031"],
             "nr": ["https://www.amazon.es/gp/new-releases/computers/938011031"],
             "search": ["webcam streaming 1080p 4k", "camara web streaming"]},
            {"code": "cartes-acquisition", "cat": "streaming", "target": 50,
             "bs": [], "nr": [],
             "search": ["capturadora video hdmi streaming", "elgato hd60", "avermedia capturadora"]},
            {"code": "eclairage-streaming", "cat": "streaming", "target": 50,
             "bs": [], "nr": [],
             "search": ["luz streaming key light elgato", "aro luz streaming escritorio", "panel led streaming"]},
            {"code": "micros", "cat": "streaming", "target": 50,
             "bs": ["https://www.amazon.es/gp/bestsellers/computers/938013031"],
             "nr": ["https://www.amazon.es/gp/new-releases/computers/938013031"],
             "search": ["microfono usb streaming gaming", "fifine microfono", "elgato wave"]},
            {"code": "mousses-acoustiques", "cat": "streaming", "target": 50,
             "bs": [], "nr": [],
             "search": ["paneles acusticos espuma estudio", "espuma acustica streaming"]},
            {"code": "stream-decks", "cat": "streaming", "target": 50,
             "bs": [], "nr": [],
             "search": ["elgato stream deck", "controlador streaming botones"]},
            {"code": "supports-micro", "cat": "streaming", "target": 50,
             "bs": [], "nr": [],
             "search": ["brazo microfono escritorio", "soporte brazo microfono streaming"]},
        ],
    },
    {
        "section": "chairs_desks",
        "title": "Sièges et bureaux",
        "min_cat_ok": {},
        "submenus": [
            {"code": "sieges-best-sellers", "cat": "gaming-chairs", "target": 50,
             "bs": ["https://www.amazon.es/gp/bestsellers/home/3649642031"],
             "nr": ["https://www.amazon.es/gp/new-releases/home/3649642031"],
             "search": ["silla gaming"]},
            {"code": "sieges-cuir", "cat": "gaming-chairs", "target": 50,
             "bs": [], "nr": [],
             "search": ["silla gaming cuero autentico", "noblechairs cuero"]},
            {"code": "sieges-tissu", "cat": "gaming-chairs", "target": 50,
             "bs": [], "nr": [],
             "search": ["silla gaming tela transpirable", "silla gaming tejido"]},
            {"code": "sieges-ergonomiques", "cat": "gaming-chairs", "target": 50,
             "bs": [], "nr": [],
             "search": ["silla ergonomica gaming oficina"]},
            {"code": "sieges-similicuir", "cat": "gaming-chairs", "target": 50,
             "bs": [], "nr": [],
             "search": ["silla gaming cuero sintetico pu", "dxracer silla gaming", "arozzi silla"]},
            {"code": "sieges-xl", "cat": "gaming-chairs", "target": 50,
             "bs": [], "nr": [],
             "search": ["silla gaming xl grande 150kg", "silla gaming alta resistente"]},
            {"code": "bureaux-best-sellers", "cat": "gaming-desks", "target": 50,
             "bs": ["https://www.amazon.es/gp/bestsellers/home/3649641031"],
             "nr": ["https://www.amazon.es/gp/new-releases/home/3649641031"],
             "search": ["escritorio gaming"]},
            {"code": "bureaux-assis-debout", "cat": "gaming-desks", "target": 50,
             "bs": [], "nr": [],
             "search": ["escritorio elevable electrico gaming", "mesa elevable sentado pie"]},
            {"code": "coussins", "cat": "chair-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["cojin lumbar silla gaming", "almohada cuello silla gaming"]},
            {"code": "roues", "cat": "chair-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["ruedas silla gaming silicona", "ruedas repuesto silla oficina"]},
            {"code": "verins", "cat": "chair-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["piston gas silla oficina gaming", "cilindro elevacion silla"]},
            {"code": "repose-pieds", "cat": "chair-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["reposapies ergonomico escritorio silla"]},
            {"code": "kits-nettoyage-siege", "cat": "chair-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["kit limpieza cuero silla", "limpiador cuero sintetico silla"]},
            {"code": "accessoires-bureaux", "cat": "desk-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["organizador cables escritorio gaming", "bandeja cables escritorio"]},
        ],
    },
    {
        "section": "headset",
        "title": "Accessoires casques et IEM",
        "min_cat_ok": {},
        "submenus": [
            {"code": "supports-casque", "cat": "headset-accessories", "target": 50,
             "bs": [], "nr": [],
             "search": ["soporte auriculares escritorio gaming", "colgador cascos gaming rgb"]},
        ],
    },
]

# ── Keyword rules for multi-menu tagging & off-topic filtering ────────────────
MENU_RULES: dict[str, tuple[str, ...]] = {
    "claviers-best-sellers": ("teclado", "keyboard"),
    "souris-best-sellers": ("ratón", "raton", "mouse"),
    "tapis-control": ("alfombrilla", "mousepad", "mouse pad"),
    "streaming-best-sellers": ("stream", "elgato", "webcam", "micrófono", "microfono", "capturadora", "luz"),
    "sieges-best-sellers": ("silla", "chair"),
    "bureaux-best-sellers": ("escritorio", "mesa", "desk"),
    "claviers-magnetiques": ("magnét", "magnet", "hall effect", "efecto hall", "rapid trigger", "wooting", "akko tac", "mchose ace", "he "),
    "claviers-mecaniques": ("mecánic", "mecanic", "mechanical", "switch", "gateron", "cherry mx", "kailh", "outemu", "hot-swap", "hotswap"),
    "claviers-sans-fil": ("inalámbr", "inalambr", "wireless", "bluetooth", "2.4g", "2,4g", "tri-mode", "trimode"),
    "claviers-blancs": ("blanco", "blanca", "white", "nieve"),
    "barebones": ("barebone", "barebones", "sin switches", "sin teclas", "diy kit"),
    "claviers-iso-fr": ("azerty", "iso-fr", "iso fr", "francés", "frances", "french"),
    "claviers-65": ("65%", "65 %", "68 teclas", "67 teclas", "66 teclas"),
    "claviers-75": ("75%", "75 %", "84 teclas", "82 teclas", "81 teclas"),
    "claviers-tkl": ("tkl", "tenkeyless", "80%", "87 teclas", "88 teclas"),
    "claviers-fullsize": ("100%", "full size", "full-size", "tamaño completo", "104 teclas", "105 teclas", "con teclado numérico"),
    "paves-numeriques": ("numpad", "teclado numérico", "teclado numerico", "numérico", "numerico"),
    "claviers-low-profile": ("low profile", "low-profile", "perfil bajo", "bajo perfil"),
    "keycaps": ("keycap", "keycaps", "teclas pbt", "teclas abs", "juego de teclas", "set de teclas"),
    "switches": ("switch", "switches", "interruptor", "interruptores"),
    "pieces-clavier": ("estabilizador", "stabilizer", "espuma", "foam", "pcb", "plate", "placa"),
    "outils-clavier": ("extractor", "puller", "lubric", "lube", "cepillo", "herramienta"),
    "grips-clavier": ("grip", "cinta", "agarre", "antideslizante"),
    "repose-poignets-clavier": ("reposamuñecas", "reposamunecas", "wrist rest"),
    "cables-clavier": ("cable", "espiral", "coiled", "aviador", "aviator"),
    "souris-4k-8k": ("4k", "8k", "4000hz", "8000hz", "4000 hz", "8000 hz"),
    "souris-sans-fil": ("inalámbr", "inalambr", "wireless", "bluetooth", "2.4g", "lightspeed", "hyperspeed"),
    "souris-magnetiques": ("magnét", "magnet", "carga magnética"),
    "souris-ultra-legeres": ("ultraliger", "ultra-liger", "lightweight", "superlight", "49g", "50g", "52g", "54g", "55g", "58g", "45g", "40g", "39g"),
    "souris-magnesium": ("magnesio", "magnesium", "wlmouse"),
    "souris-blanches": ("blanco", "blanca", "white"),
    "souris-symetriques": ("simétric", "simetric", "ambidiestr"),
    "souris-ergonomiques": ("ergonóm", "ergonom", "g502", "deathadder"),
    "souris-gaucher": ("zurdo", "zurdos", "left-handed", "ambidiestr"),
    "souris-fingertip": ("fingertip", "compacto", "compacta", "ligero"),
    "souris-claw-grip": ("claw", "garra", "atlantis", "x2h"),
    "souris-mini": ("mini", "pequeño", "pequeña", "small"),
    "dongles-souris": ("dongle", "receptor", "receiver", "4k", "8k"),
    "grips-souris": ("grip", "cinta", "antideslizante"),
    "modding-souris": ("microswitch", "switch", "encoder", "omron", "kailh", "huano"),
    "repose-poignets-souris": ("reposamuñecas", "reposamunecas", "wrist rest"),
    "mouse-bungees": ("bungee", "soporte cable"),
    "patins-verre": ("cristal", "vidrio", "glass", "superglide"),
    "patins-ptfe": ("ptfe", "teflón", "teflon", "patines", "skates", "feet"),
    "manchettes-gaming": ("manguito", "sleeve", "manga"),
    "tapis-control": ("control", "tela", "paño", "cloth"),
    "tapis-speed": ("speed", "velocidad", "rápid", "rapid"),
    "tapis-xl-xxl": ("xl", "xxl", "3xl", "900x400", "800x300", "grande", "extendid", "escritorio"),
    "tapis-verre-hybride": ("cristal", "vidrio", "glass", "híbrid", "hibrid", "cordura", "skypad", "wallhack"),
    "webcams": ("webcam", "cámara web", "camara web", "1080p", "4k"),
    "cartes-acquisition": ("capturadora", "capture card", "hdmi", "hd60", "4k60"),
    "eclairage-streaming": ("luz", "aro", "key light", "led", "iluminación", "anillo"),
    "micros": ("micrófono", "microfono", "mic", "condensador", "dinámico", "xlr", "usb"),
    "mousses-acoustiques": ("espuma", "acústic", "acustic", "panel", "insonoriz"),
    "stream-decks": ("stream deck", "controlador", "teclas lcd", "loupedeck"),
    "supports-micro": ("brazo", "soporte", "boom arm", "trípode"),
    "sieges-cuir": ("cuero auténtico", "cuero genuino", "piel auténtica", "real leather"),
    "sieges-tissu": ("tela", "tejido", "transpirable", "fabric", "lino"),
    "sieges-ergonomiques": ("ergonóm", "ergonom", "malla", "mesh", "lumbar"),
    "sieges-similicuir": ("cuero sintético", "piel sintética", "polipiel", "pu", "similicuir"),
    "sieges-xl": ("xl", "xxl", "150 kg", "150kg", "160 kg", "180 kg", "grande", "alta resistencia"),
    "bureaux-assis-debout": ("elevable", "eléctrico", "electrico", "standing", "altura ajustable", "motor"),
    "coussins": ("cojín", "cojin", "almohada", "lumbar", "cervical"),
    "roues": ("rueda", "ruedas", "caster"),
    "verins": ("pistón", "piston", "cilindro", "gas"),
    "repose-pieds": ("reposapiés", "reposapies", "footrest"),
    "kits-nettoyage-siege": ("limpiador", "limpieza", "cuidado cuero"),
    "accessoires-bureaux": ("organizador", "bandeja", "cable", "soporte", "escritorio"),
    "supports-casque": ("soporte", "colgador", "stand", "auriculares", "cascos"),
}


# ── Category gate: the TITLE must name the product type, and must not name another ──
# (require, deny). Evaluated on the title only, case-insensitive.
CATEGORY_GATE: dict[str, tuple[tuple[str, ...], tuple[str, ...]]] = {
    "keyboards": (("teclado", "keyboard", "numpad", "numérico", "numerico"),
                  ("alfombrilla", "funda", "pegatina", "sticker", "keycaps", "solo teclas", "reposamuñecas")),
    "keyboard-accessories": ((),
                             ("alfombrilla", "mousepad", "mouse pad", "ratón gaming", "raton gaming", "silla")),
    "mice": (("ratón", "raton", "mouse"),
             ("alfombrilla", "mousepad", "mouse pad", "teclado y rat", "pack teclado", "combo", "patines", "grip tape")),
    "mouse-accessories": ((),
                          ("alfombrilla", "mousepad", "mouse pad", "teclado mecánico", "teclado mecanico", "silla")),
    "mousepads": (("alfombrilla", "mousepad", "mouse pad", "tapete", "desk mat", "deskmat"),
                  ("ratón inalámbrico", "raton inalambrico", "teclado mecánico", "teclado mecanico")),
    "streaming": ((), ("alfombrilla", "silla")),
    "gaming-chairs": (("silla", "chair", "sillón", "sillon"),
                      ("funda", "cojín", "cojin", "rueda", "pistón", "piston", "alfombra")),
    "gaming-desks": (("escritorio", "mesa", "desk"),
                     ("organizador", "alfombrilla", "lámpara", "lampara", "soporte monitor")),
    "chair-accessories": ((), ("escritorio", "alfombrilla")),
    "desk-accessories": ((), ("silla gaming", "alfombrilla")),
    "headset-accessories": (("soporte", "colgador", "stand", "gancho", "percha"), ("micrófono", "microfono")),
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
    dedup = list(dict.fromkeys(menus))
    return f"menu={','.join(dedup)}|rang={rank}"


def record_text(rec: dict[str, str]) -> str:
    # Title + key points only: the long description and the spec table mention
    # too many unrelated words ("antideslizante", "cable"…) and caused misfiling.
    return " ".join([
        rec.get("titre", ""),
        rec.get("puces", ""),
    ]).casefold()


def fits_submenu(code: str, cat: str, rec: dict[str, str]) -> bool:
    if code in rs.ALL_CODES:
        return passes_category_gate(cat, rec.get("titre", "")) and rs.fits(code, rec)
    return passes_category_gate(cat, rec.get("titre", "")) and is_relevant_for_submenu(code, record_text(rec))


def matching_menus_for_record(cat: str, rec: dict[str, str], primary_menu: str) -> list[str]:
    text = record_text(rec)
    menus = [primary_menu]
    if cat in ("mice", "mouse-accessories"):
        return list(dict.fromkeys(menus + sorted(rs.mouse_codes(rec))))
    cat_menus = [
        sm["code"]
        for sec in SECTIONS
        for sm in sec["submenus"]
        if sm["cat"] == cat
    ]
    for code in cat_menus:
        if code == primary_menu:
            continue
        kws = MENU_RULES.get(code)
        if kws and any(kw in text for kw in kws):
            menus.append(code)
    return menus


def is_relevant_for_submenu(code: str, text: str) -> bool:
    kws = MENU_RULES.get(code)
    if not kws:
        return True
    return any(kw in text for kw in kws)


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
                cb.safe_print(f"    CAPTCHA sur recherche {url} — pause 60s")
                time.sleep(60)
                continue
            break
        items = page.locator('div[data-component-type="s-search-result"][data-asin]').evaluate_all(
            "els => els.map(e => e.getAttribute('data-asin') || '')"
        )
        for asin in items:
            asin = asin.strip()
            if len(asin) == 10 and asin not in seen:
                seen.add(asin)
                rank += 1
                results.append((asin, rank))
        time.sleep(random.uniform(1.5, 2.5))
    return results


def update_gaming_progress(menu_meta: dict[str, dict[str, Any]], complete: bool = False) -> None:
    rows = load_csv(OUTPUT_CSV)
    ok_counts: Counter[str] = Counter()
    ign_reasons: dict[str, Counter[str]] = {}
    for r in rows:
        menus = parse_menus(r.get("source", ""))
        st = r.get("statut", "")
        for m in menus:
            if st == "ok":
                ok_counts[m] += 1
            elif st == "ignore":
                ign_reasons.setdefault(m, Counter())[r.get("erreur", "ignoré")] += 1

    lines = [
        "# Progression — Mission Gaming & Informatique (Antigravity)",
        "",
        f"État : {'terminé' if complete else 'en cours'}. Destination : Madrid 28001. (Calculé depuis `fiches.csv`)",
        "",
        "| Rayon | Sous-menu (`source`) | Fiches `ok` / Objectif | Statut | Ignorées et raisons | Sources utilisées |",
        "|---|---|---:|---|---|---|",
    ]
    for sec in SECTIONS:
        for sm in sec["submenus"]:
            code = sm["code"]
            ok_n = ok_counts[code]
            target = sm["target"]
            meta = menu_meta.get(code, {})
            status = meta.get("status") or ("terminé" if ok_n >= target else "en attente")
            reasons = ign_reasons.get(code, Counter())
            ign_str = f"{sum(reasons.values())} (" + "; ".join(f"{k}: {v}" for k, v in reasons.items()) + ")" if reasons else "0"
            src_str = meta.get("sources", "—")
            lines.append(f"| `{sm['cat']}` | `{code}` | {ok_n} / {target} | {status} | {ign_str} | {src_str} |")
    lines.append("")
    if complete:
        lines.append("Mission terminée")
    PROGRESS_FILE.write_text("\n".join(lines), encoding="utf-8")


def write_gaming_report(menu_meta: dict[str, dict[str, Any]]) -> None:
    rows = load_csv(OUTPUT_CSV)
    ok_counts: Counter[str] = Counter()
    ign_reasons: dict[str, Counter[str]] = {}
    for r in rows:
        menus = parse_menus(r.get("source", ""))
        st = r.get("statut", "")
        for m in menus:
            if st == "ok":
                ok_counts[m] += 1
            elif st == "ignore":
                ign_reasons.setdefault(m, Counter())[r.get("erreur", "ignoré")] += 1

    lines = [
        "# Rapport — Mission Gaming & Informatique (Antigravity)",
        "",
        f"- Total fiches `fiches.csv` : {len(rows)} ({sum(1 for r in rows if r['statut']=='ok')} `ok`)",
        "",
        "| Rayon | Sous-menu | Collectés (`ok`) | Objectif | Statut | Ignorés et raisons |",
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
            ign_str = f"{sum(reasons.values())} (" + "; ".join(f"{k}: {v}" for k, v in reasons.items()) + ")" if reasons else "0"
            lines.append(f"| `{sm['cat']}` | `{code}` | {ok_n} | {target} | {status} | {ign_str} |")
    lines.append("")
    REPORT_FILE.write_text("\n".join(lines), encoding="utf-8")


# ── Autonomous runner ─────────────────────────────────────────────────────────
STATE_FILE = HERE / "etat_gaming.json"
DIAG_FILE = HERE / "debug" / "diagnostic.md"
ERROR_LOG = HERE / "debug" / "erreurs.log"
QC_WINDOW = 25
QC_MAX_BAD_RATIO = 0.20
QC_MAX_TRIPS = 3          # after this many quality stops on one submenu, move on
MAX_CONSECUTIVE_CAPTCHA = 3


class RestartSession(Exception):
    """Close the browser, pause, then reopen a fresh session and carry on."""


def log(message: str) -> None:
    cb.safe_print(f"[{time.strftime('%H:%M:%S')}] {message}")


def load_state() -> dict[str, Any]:
    if STATE_FILE.exists():
        try:
            state = json.loads(STATE_FILE.read_text(encoding="utf-8"))
            state.setdefault("menu_meta", {})
            state.setdefault("qc_trips", {})
            return state
        except json.JSONDecodeError:
            pass
    return {"menu_meta": {}, "qc_trips": {}}


def save_state(state: dict[str, Any]) -> None:
    STATE_FILE.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")


FOREIGN_CATS: set[str] = set()  # categories another collector is working on: its version wins
DROPPED: set[str] = set()   # ASINs removed on purpose (to be retried), never merged back


def merge_and_save(rows: list[dict[str, str]], by_asin: dict[str, int]) -> None:
    """Another process may write the same fiches.csv: keep its rows, then write ours."""
    known = {r.get("asin", "").strip() for r in rows}
    added = 0
    disk = load_csv(OUTPUT_CSV)
    if FOREIGN_CATS:
        disk_by_asin = {r.get("asin", "").strip(): r for r in disk}
        for i, r in enumerate(rows):
            d = disk_by_asin.get(r.get("asin", "").strip())
            if d is not None and r.get("categorie") in FOREIGN_CATS:
                rows[i] = d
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


def add_sources(meta: dict[str, Any], labels: list[str]) -> None:
    previous = [s for s in (meta.get("sources") or "").split(", ") if s and s != "—"]
    meta["sources"] = ", ".join(dict.fromkeys(previous + labels)) or "—"


def open_session(pw: Any, args: argparse.Namespace) -> tuple[Any, Any, Page]:
    browser = pw.chromium.launch(headless=args.headless, channel=args.navigateur or None)
    ctx = browser.new_context(locale="es-ES", viewport={"width": 1365, "height": 900})
    page = ctx.new_page()
    page.goto("https://www.amazon.es/dp/B0FL7J1HCH", wait_until="domcontentloaded", timeout=45000)
    cb.dismiss_cookie_banner(page)
    if cb.is_captcha(page):
        ctx.close()
        browser.close()
        raise RestartSession("CAPTCHA dès l'ouverture d'Amazon.es")
    cb.set_delivery_postal_code(page, args.postal_code)
    return browser, ctx, page


def repair_specs(rows: list[dict[str, str]]) -> None:
    """Re-read the spec table from the saved HTML where label and value were mixed up."""
    fixed = 0
    for r in rows:
        if r.get("categorie") in FOREIGN_CATS:
            continue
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
        log(f"Fiches techniques réparées depuis le HTML : {fixed}")


def ok_count_for(rows: list[dict[str, str]], code: str) -> int:
    return sum(1 for r in rows if r.get("statut") == "ok" and code in parse_menus(r.get("source", "")))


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

    # Re-read the other agent's file before every submenu (no duplicates across folders).
    copilot_asins = {r["asin"].strip() for r in load_csv(COPILOT_CSV) if r.get("asin", "").strip()}

    # Existing ok products of this category that fit this submenu count for it too.
    for r in rows:
        if r.get("categorie") == cat and r.get("statut") == "ok":
            menus = parse_menus(r.get("source", ""))
            if code not in menus and fits_submenu(code, cat, r):
                menus.append(code)
                r["source"] = format_source(menus, r.get("rang", "0"))
            elif code in menus and code in rs.ALL_CODES and code != "souris-best-sellers" and not fits_submenu(code, cat, r):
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

    def iter_tier_batches():
        for url in sm["bs"]:
            cands = cb.collect_bestseller_asins(page, url)
            yield f"BestSellers({url.split('/')[-1]})", [(a, i + 1) for i, (a, _) in enumerate(cands)]
        for url in sm["nr"]:
            cands = cb.collect_bestseller_asins(page, url)
            yield f"NewReleases({url.split('/')[-1]})", [(a, i + 1) for i, (a, _) in enumerate(cands)]
        for q in sm["search"]:
            yield f"Search({q})", collect_search_asins(page, q, max_pages=3)

    try:
        for src_label, cands in iter_tier_batches():
            if ok_count >= target:
                break
            used_sources.append(src_label)
            log(f"  Source {src_label}: {len(cands)} candidats")
            if not cands and cb.is_captcha(page):
                raise RestartSession(f"CAPTCHA sur la source {src_label}")

            for asin, rank in cands:
                if ok_count >= target:
                    break
                if asin in copilot_asins:
                    continue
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
                        rec["source"] = format_source(matching_menus_for_record(cat, rec, code), rank)
                        ok_count += 1
                elif rec["statut"] == "ignore":
                    rec["source"] = format_source([code], rank)
                    bad = not rec.get("prix", "").strip()
                else:  # captcha / erreur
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
                    drop = {id(r) for r, _ in window if r.get("statut") == "captcha"}
                    DROPPED.update(r.get("asin", "") for r, _ in window if r.get("statut") == "captcha")
                    rows[:] = [r for r in rows if id(r) not in drop]
                    reindex(rows, by_asin)
                    raise RestartSession(f"{consecutive_captcha} CAPTCHA d'affilée sur {code}")

                if len(window) >= QC_WINDOW:
                    bad_recs = [r for r, b in window if b]
                    if len(bad_recs) / len(window) > QC_MAX_BAD_RATIO:
                        # Amazon is probably throttling (pages without price/buy box):
                        # forget these products so they are retried after the pause.
                        drop = {id(r) for r in bad_recs}
                        DROPPED.update(r.get("asin", "") for r in bad_recs)
                        rows[:] = [r for r in rows if id(r) not in drop]
                        reindex(rows, by_asin)
                        trips = state["qc_trips"].get(code, 0) + 1
                        state["qc_trips"][code] = trips
                        DIAG_FILE.parent.mkdir(exist_ok=True)
                        DIAG_FILE.write_text(
                            f"# Contrôle qualité ({code}) — {time.strftime('%Y-%m-%d %H:%M')}\n\n"
                            f"{len(bad_recs)}/{len(window)} erreurs ou sans prix (arrêt n°{trips}).\n"
                            f"Dernier: {asin} ({rec['erreur']})\n"
                            "Ces produits seront réessayés après la pause.\n",
                            encoding="utf-8",
                        )
                        raise RestartSession(f"contrôle qualité sur {code}: {len(bad_recs)}/{len(window)}")
                    window.clear()

                time.sleep(random.uniform(3.0, 7.0))
                if counters["processed"] % 50 == 0:
                    log("  Pause de 2 minutes (50 fiches)...")
                    time.sleep(120)
    finally:
        add_sources(meta, used_sources)

    meta["status"] = "terminé" if ok_count >= target else f"épuisé ({ok_count}/{target} après toutes les sources)"


def run_all(page: Page, rows, by_asin, state, counters, args: argparse.Namespace) -> None:
    for sec in SECTIONS:
        if args.section and sec["section"] != args.section:
            continue
        if sec["section"] in args.exclure:
            continue
        log(f"================ {sec['title']} ================")
        for sm in sec["submenus"]:
            code = sm["code"]
            meta = state["menu_meta"].setdefault(code, {})
            status = meta.get("status", "")
            if status.startswith("épuisé") or status.startswith("erreur"):
                log(f"--- {code}: {status} (ignoré, --reessayer-epuises pour le refaire) ---")
                continue
            if state["qc_trips"].get(code, 0) >= QC_MAX_TRIPS:
                meta["status"] = f"erreur : contrôle qualité échoué {QC_MAX_TRIPS} fois (voir debug/diagnostic.md)"
                log(f"--- {code}: {meta['status']} ---")
                continue
            try:
                run_submenu(page, sm, rows, by_asin, state, counters)
            finally:
                merge_and_save(rows, by_asin)
                save_state(state)
                update_gaming_progress(state["menu_meta"], complete=False)


def all_done(rows: list[dict[str, str]], state: dict[str, Any]) -> bool:
    for sec in SECTIONS:
        for sm in sec["submenus"]:
            status = state["menu_meta"].get(sm["code"], {}).get("status", "")
            if ok_count_for(rows, sm["code"]) < sm["target"] and not status.startswith(("épuisé", "erreur")):
                return False
    return True


def main() -> None:
    parser = argparse.ArgumentParser(description="Collecte Mission Gaming Antigravity (autonome, reprend où elle s'est arrêtée)")
    parser.add_argument("--postal-code", default="28001")
    parser.add_argument("--section", default="", help="Optionnel: keyboards|mice|mousepads|streaming|chairs_desks|headset")
    parser.add_argument("--exclure", default="", help="Sections à laisser à une autre collecte, ex: keyboards,mice")
    parser.add_argument("--navigateur", default="msedge", help="msedge (défaut), chrome, ou vide pour le Chromium de Playwright")
    parser.add_argument("--headless", action="store_true", help="Navigateur invisible (Amazon bloque plus souvent)")
    parser.add_argument("--pause-qc", type=int, default=900, help="Pause en secondes après un CAPTCHA ou un contrôle qualité (défaut 15 min)")
    parser.add_argument("--max-reprises", type=int, default=40, help="Nombre maximum de redémarrages automatiques")
    parser.add_argument("--reessayer-epuises", action="store_true", help="Refaire les sous-menus marqués épuisés ou en erreur")
    args = parser.parse_args()
    args.exclure = {x.strip() for x in args.exclure.split(",") if x.strip()}
    for sec in SECTIONS:
        if sec["section"] in args.exclure or (args.section and sec["section"] != args.section):
            FOREIGN_CATS.update(sm["cat"] for sm in sec["submenus"])

    rows = load_csv(OUTPUT_CSV)
    # Technical failures from earlier runs are retried, not kept.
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
    log(f"Départ : {sum(1 for r in rows if r.get('statut') == 'ok')} fiches ok déjà collectées.")

    with sync_playwright() as pw:
        while not stop:
            pause: int | None = None
            browser = ctx = None
            try:
                browser, ctx, page = open_session(pw, args)
                run_all(page, rows, by_asin, state, counters, args)
            except KeyboardInterrupt:
                log("Arrêt demandé (Ctrl+C) — tout est enregistré, relancer pour reprendre.")
                stop = True
            except RestartSession as reason:
                log(f"Pause : {reason}")
                pause = args.pause_qc
            except Exception as error:  # browser crash, network, Amazon layout hiccup…
                import traceback
                ERROR_LOG.parent.mkdir(exist_ok=True)
                with ERROR_LOG.open("a", encoding="utf-8") as f:
                    f.write(f"\n=== {time.strftime('%Y-%m-%d %H:%M:%S')} ===\n{traceback.format_exc()}")
                log(f"Erreur inattendue ({type(error).__name__}: {error}) — détail dans debug/erreurs.log")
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
                log(f"Trop de redémarrages ({args.max_reprises}) — arrêt. Relancer plus tard pour reprendre.")
                break
            log(f"Reprise automatique n°{restarts} dans {pause // 60} min {pause % 60} s...")
            try:
                time.sleep(pause)
            except KeyboardInterrupt:
                log("Arrêt demandé pendant la pause.")
                break

    complete = not args.section and not args.exclure and all_done(rows, state)
    update_gaming_progress(state["menu_meta"], complete=complete)
    write_gaming_report(state["menu_meta"])
    log("Mission terminée." if complete else "Collecte arrêtée — relancer le même script pour reprendre.")


def notify_stop(message: str) -> None:
    """Pop-up Windows au premier plan quand la collecte s'arrête."""
    try:
        import ctypes
        ctypes.windll.user32.MessageBoxW(0, message, "Collecte Gaming Amazon.es", 0x40000 | 0x1000 | 0x40)
    except Exception:
        pass


if __name__ == "__main__":
    try:
        main()
        progress = PROGRESS_FILE.read_text(encoding="utf-8") if PROGRESS_FILE.exists() else ""
        if "Mission terminée" in progress:
            notify_stop("La collecte est terminée. Voir rapport.md.")
        else:
            notify_stop("La collecte s'est arrêtée avant la fin.\nRelancer lancer-collecte.bat pour reprendre.")
    except BaseException as error:
        notify_stop(f"La collecte a planté : {type(error).__name__}: {error}\nRelancer lancer-collecte.bat pour reprendre.")
        raise
