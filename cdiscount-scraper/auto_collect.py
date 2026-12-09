"""Collecte automatique de catégories Cdiscount, avec reprise après blocage.

Catégories traitées l'une après l'autre : --url (répétable), lignes d'un fichier
--urls-file (une URL de catégorie /l-....html par ligne, # pour commenter), et avec
--discover les catégories trouvées dans le menu du site (ajoutées à categories.txt).
L'avancement par catégorie est gardé dans data/logs/auto_collect_done.txt :
une catégorie finie n'est pas refaite au prochain lancement.

Boucle : lance `scraper.py collect` ; si Cdiscount bloque (HTTP 403 / CAPTCHA),
attend puis relance (les produits déjà en base sont ignorés). S'arrête quand une
passe se termine sans blocage, ou après --max-rounds passes. Exporte ensuite
le catalogue en Excel, JSON et génère le rapport.

Exemple :
    .\\.venv\\Scripts\\python.exe auto_collect.py --url <URL_CATEGORIE> --wait-minutes 30
"""

from __future__ import annotations

import argparse
import datetime as dt
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PY = sys.executable
BLOCK_MARKERS = ("Blocage détecté", "HTTP 403", "CAPTCHA")
DEFAULT_URL = (
    "https://www.cdiscount.com/informatique/ordinateurs-pc-portables/"
    "pc-portable-bureautique/l-1070904.html"
)


def log(msg: str) -> None:
    line = f"{dt.datetime.now():%Y-%m-%d %H:%M:%S} | {msg}"
    print(line, flush=True)
    with (ROOT / "data" / "logs" / "auto_collect.log").open("a", encoding="utf-8") as f:
        f.write(line + "\n")


def run(args: list[str]) -> str:
    env = {**os.environ, "PYTHONIOENCODING": "utf-8"}
    proc = subprocess.run(
        [PY, "scraper.py", *args], cwd=ROOT, env=env,
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    return (proc.stdout or "") + (proc.stderr or "")


def discover_listing_urls() -> list[str]:
    """Run list-categories and keep only product listing URLs (/l-...)."""
    out = run(["list-categories"])
    urls = []
    for line in out.splitlines():
        if " -> " in line:
            url = line.rsplit(" -> ", 1)[1].strip()
            if "/l-" in url and url not in urls:
                urls.append(url)
    return urls


def collect_category(url: str, a: argparse.Namespace) -> bool:
    """Collect one category until a pass ends without block. Returns True if complete."""
    for round_no in range(1, a.max_rounds + 1):
        log(f"[{url}] passe {round_no}")
        out = run(["collect", "--url", url, "--limit", str(a.limit), "--max-pages", str(a.max_pages)])
        summary = next((l for l in out.splitlines() if l.startswith("Collecte terminée")), "(pas de résumé)")
        log(f"[{url}] {summary}")
        if not any(m in out for m in BLOCK_MARKERS):
            return True
        log(f"Blocage Cdiscount. Pause de {a.wait_minutes:.0f} min avant de reprendre.")
        time.sleep(a.wait_minutes * 60)
    log(f"[{url}] arrêt après {a.max_rounds} passes : catégorie incomplète.")
    return False


def export_all() -> None:
    for fmt in ("xlsx", "json"):
        log(run(["export", "--format", fmt]).strip().splitlines()[-1])
    log(run(["report"]).strip().splitlines()[0])


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--url", action="append", default=[], help="URL de catégorie (répétable).")
    p.add_argument("--urls-file", type=Path, default=ROOT / "categories.txt", help="Fichier d'URLs de catégories.")
    p.add_argument("--discover", action="store_true", help="Ajouter les catégories du menu Cdiscount.")
    p.add_argument("--limit", type=int, default=5000, help="Produits max par catégorie.")
    p.add_argument("--max-pages", type=int, default=100, help="Pages max par catégorie.")
    p.add_argument("--wait-minutes", type=float, default=30, help="Attente en minutes après chaque blocage.")
    p.add_argument("--max-rounds", type=int, default=200, help="Relances max par catégorie.")
    a = p.parse_args()

    (ROOT / "data" / "logs").mkdir(parents=True, exist_ok=True)
    if not a.urls_file.exists():
        a.urls_file.write_text(f"# Une URL de catégorie Cdiscount par ligne\n{DEFAULT_URL}\n", encoding="utf-8")
    file_urls = [l.strip() for l in a.urls_file.read_text(encoding="utf-8").splitlines()
                 if l.strip() and not l.strip().startswith("#")]
    if a.discover:
        found = [u for u in discover_listing_urls() if u not in file_urls]
        log(f"Découverte : {len(found)} nouvelles catégories ajoutées à {a.urls_file.name}")
        if found:
            with a.urls_file.open("a", encoding="utf-8") as f:
                f.write("\n".join(found) + "\n")
            file_urls += found

    queue = list(dict.fromkeys(a.url + file_urls))
    done_file = ROOT / "data" / "logs" / "auto_collect_done.txt"
    done = set(done_file.read_text(encoding="utf-8").split()) if done_file.exists() else set()
    todo = [u for u in queue if u not in done]
    log(f"{len(todo)} catégories à traiter ({len(queue) - len(todo)} déjà finies).")

    tried: set[str] = set()
    while True:
        # Relit categories.txt à chaque tour : les catégories ajoutées en cours de route sont prises.
        file_urls = [l.strip() for l in a.urls_file.read_text(encoding="utf-8").splitlines()
                     if l.strip() and not l.strip().startswith("#")]
        done = set(done_file.read_text(encoding="utf-8").split()) if done_file.exists() else set()
        todo = [u for u in dict.fromkeys(a.url + file_urls) if u not in done and u not in tried]
        if not todo:
            break
        url = todo[0]
        tried.add(url)
        log(f"=== Catégorie ({len(todo)} restantes) : {url}")
        if collect_category(url, a):
            with done_file.open("a", encoding="utf-8") as f:
                f.write(url + "\n")
        export_all()  # Excel à jour après chaque catégorie
    log("Toutes les catégories sont traitées.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
