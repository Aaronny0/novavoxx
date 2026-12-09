"""Tri des souris et accessoires souris en sous-catégories.

Source : docs/souris-sous-categories.md (captures du menu envoyées par l'utilisateur).
Un produit peut porter plusieurs codes. Chaque règle lit le titre et les points clés ;
le poids lit aussi la fiche technique.
"""
from __future__ import annotations

import json
import re

MICE_CODES = (
    "souris-best-sellers", "souris-4k-8k", "souris-sans-fil", "souris-magnetiques",
    "souris-ultra-legeres", "souris-magnesium", "souris-blanches",
    "souris-symetriques", "souris-ergonomiques", "souris-gaucher",
    "souris-fingertip", "souris-claw-grip", "souris-mini",
)
ACCESSORY_CODES = (
    "dongles-souris", "grips-souris", "modding-souris", "repose-poignets-souris",
    "mouse-bungees", "patins-verre", "patins-ptfe", "manchettes-gaming",
)
ALL_CODES = MICE_CODES + ACCESSORY_CODES


def _has(text: str, *words: str) -> bool:
    return any(w in text for w in words)


def _re(text: str, pattern: str) -> bool:
    return re.search(pattern, text) is not None


def weight_grams(rec: dict[str, str]) -> float | None:
    """Plus petit poids plausible (20–200 g) annoncé dans le titre, les points clés ou la fiche."""
    # Priority: weight in the title, then in the key points next to "peso/ligero…", then the spec table.
    pattern = r"(\d{2,3}(?:[.,]\d)?)\s?(?:g|gr|gramos|grams)\b"
    skip = ("aceleraci", "acceleration", "pesas", "ajuste de peso", "contrapeso", "x ")

    def plausible(vals: list[float]) -> float | None:
        vals = [v for v in vals if 20 <= v <= 200]
        return vals[0] if vals else None

    title = (rec.get("titre") or "").casefold()
    found = plausible([
        float(m.group(1).replace(",", "."))
        for m in re.finditer(pattern, title)
        if not any(k in title[max(0, m.start() - 20):m.start()] for k in skip)
    ])
    if found is not None:
        return found
    puces = (rec.get("puces") or "").casefold()
    found = plausible([
        float(m.group(1).replace(",", "."))
        for m in re.finditer(pattern, puces)
        if any(k in puces[max(0, m.start() - 35):m.start()] for k in ("peso", "pesa ", "solo", "sólo", "ligero", "ligera", "weight", "weighs"))
        and not any(k in puces[max(0, m.start() - 35):m.start()] for k in skip)
    ])
    if found is not None:
        return found
    values: list[float] = []
    try:
        specs = json.loads(rec.get("caracteristiques") or "[]")
    except json.JSONDecodeError:
        specs = []
    for s in specs:
        if "peso" not in (s.get("libelle") or "").casefold():
            continue
        v = (s.get("valeur") or "").casefold()
        m = re.search(r"(\d+(?:[.,]\d+)?)\s*(kg|kilogramos|g|gramos)\b", v)
        if m:
            n = float(m.group(1).replace(",", "."))
            values.append(n * 1000 if m.group(2).startswith("k") else n)
    plausible = [v for v in values if 20 <= v <= 200]
    return min(plausible) if plausible else None


def mouse_codes(rec: dict[str, str]) -> set[str]:
    title = (rec.get("titre") or "").casefold()
    text = f"{title} {(rec.get('puces') or '').casefold()}"
    cat = rec.get("categorie", "")
    codes: set[str] = set()

    if cat == "mice":
        if "souris-best-sellers" in (rec.get("source") or ""):
            codes.add("souris-best-sellers")
        if _re(text, r"\b[48]\s?k\b") or _re(text, r"\b[48][.\s]?000\s?hz") or _has(text, "polling rate de 8", "tasa de sondeo de 8", "tasa de sondeo de 4"):
            codes.add("souris-4k-8k")
        if _has(text, "inalámbr", "inalambr", "wireless", "2.4 ghz", "2,4 ghz", "2.4ghz", "2,4ghz", "bluetooth", "sin cable", "tri-mode", "trimode", "lightspeed", "hyperspeed"):
            codes.add("souris-sans-fil")
        if _has(text, "efecto hall", "hall effect", "interruptores magnéticos", "interruptores magneticos", "switches magnéticos", "switches magneticos", "botones magnéticos", "botones magneticos") or _re(text, r"\bhe\b"):
            codes.add("souris-magnetiques")
        w = weight_grams(rec)
        if w is not None and w <= 60:
            codes.add("souris-ultra-legeres")
        if _has(text, "magnesio", "magnesium"):
            codes.add("souris-magnesium")
        if _has(title, "blanco", "blanca", "white", "blancos", "blancas"):
            codes.add("souris-blanches")
        left = _has(text, "zurdo", "zurdos", "mano izquierda", "left-handed", "left handed")
        if _has(text, "simétric", "simetric", "ambidiestr", "ambidextr", "symmetric"):
            codes.add("souris-symetriques")
        if _has(text, "ergonómic", "ergonomic", "vertical", "diestro", "mano derecha", "right-handed") and "souris-symetriques" not in codes:
            codes.add("souris-ergonomiques")
        if left:
            codes.add("souris-gaucher")
        if _has(text, "fingertip", "punta de los dedos", "punta de dedos"):
            codes.add("souris-fingertip")
        if _has(text, "claw", "garra"):
            codes.add("souris-claw-grip")
        if _re(title, r"\bmini\b") or _has(text, "manos pequeñas", "manos pequenas", "small hands", "tamaño pequeño", "tamano pequeno"):
            codes.add("souris-mini")

    elif cat == "mouse-accessories":
        skates = _has(text, "patín", "patin", "skate", "mouse feet", "feet", "dots")
        if _has(title, "dongle", "receptor", "receiver"):
            codes.add("dongles-souris")
        if _has(text, "grip tape", "cinta de agarre", "cinta antideslizante", "adhesivo", "pegatina antideslizante", "grip") and not skates:
            codes.add("grips-souris")
        if _has(text, "paracord", "carcasa", "microswitch", "micro switch", "interruptores para ratón", "switches para ratón", "switches ratón", "rueda de desplazamiento", "encoder", "modding", "omron", "kailh gm", "huano"):
            codes.add("modding-souris")
        if _has(text, "reposamuñecas", "reposamunecas", "soporte de muñeca", "soporte muñeca", "wrist rest"):
            codes.add("repose-poignets-souris")
        if _has(text, "bungee", "soporte de cable", "soporte cable", "sujeta cable", "sujetacable"):
            codes.add("mouse-bungees")
        if skates and _has(text, "cristal", "vidrio", "glass"):
            codes.add("patins-verre")
        elif skates or _has(text, "ptfe", "teflón", "teflon"):
            codes.add("patins-ptfe")
        if _has(text, "manga de brazo", "manguito", "arm sleeve", "manga de compresión", "manga de compresion", "mangas de brazo"):
            codes.add("manchettes-gaming")
    return codes


def fits(code: str, rec: dict[str, str]) -> bool:
    if code == "souris-best-sellers":
        return rec.get("categorie") == "mice"
    return code in mouse_codes(rec)
