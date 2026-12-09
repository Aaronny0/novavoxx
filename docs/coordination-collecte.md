# Qui collecte quoi — Mission Gaming Amazon.es

Mis à jour le 09/12/2026. Chaque agent ne lance, n'arrête et ne modifie que son propre collecteur.

| Agent | Navigateur | Dossier | Partie | Lancement |
|---|---|---|---|---|
| **Copilot** (VS Code) | Chrome | `amazon-es-collecte-antigravity/` | Souris (`--section mice`), déjà en cours | `collecte_gaming.py --section mice` |
| **Cursor** | Edge | `amazon-es-collecte-antigravity/` | Partie Antigravity sauf souris, puis reclassement des souris quand Copilot a fini | `prompt-partie-antigravity.md` |
| **Kiro** | Firefox | `amazon-es-collecte/` | Partie Copilot : écrans, PC, supports, consoles, manettes | `prompt-partie-copilot.md` |
| **Claude Code** | — | — | Coordination : vérifie l'avancement sur demande | — |

Règles communes :
- Aucun ASIN en double entre `amazon-es-collecte/fiches.csv` et `amazon-es-collecte-antigravity/fiches.csv` : relire l'autre fichier avant chaque sous-menu.
- Deux collecteurs écrivent dans `amazon-es-collecte-antigravity/fiches.csv` : `collecte_gaming.py` relit le fichier et fusionne avant chaque enregistrement. Ne jamais écraser ce fichier avec une autre méthode.
- Sous-menus = menu de la boutique (`mission-gaming.md`, souris : `docs/souris-sous-categories.md`).
- Avancement : `progression.md` de chaque dossier.
