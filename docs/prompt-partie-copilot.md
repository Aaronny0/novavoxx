Exécute la **PARTIE COPILOT** de `mission-gaming.md` (à la racine du projet nivora). Lis d'abord tout ce fichier : principe « une fiche, plusieurs sous-menus », ordre des sources, règles 1 à 8. Cette partie n'a jamais été lancée en mode Mission Gaming.

**Dossier de travail : `amazon-es-collecte/` uniquement.**
Ne touche pas au dossier `amazon-es-collecte-antigravity/` : un collecteur VS Code (Chrome, souris) et un collecteur Cursor (Edge) y tournent. Ne les arrête pas et ne modifie aucun de leurs fichiers.

**Point de départ** (fiches `ok` déjà dans `amazon-es-collecte/fiches.csv`, sans aucun tag `menu=` pour l'instant) :
monitors 93 · laptops 110 · gaming-pc 10 · monitor-arms, playstation, xbox, vr-headsets, controllers, console-accessories : 0.
Les fiches existantes comptent : range-les dans leurs sous-menus (colonne `source` = `menu=…|rang=N`) au lieu de les recollecter.

**Sous-menus = ceux du menu de la boutique** (codes et objectifs dans `mission-gaming.md`) :
- PC gaming montés : PC Best-sellers, RTX 50 Series, RX 9000 Series
- Écrans : Best-sellers, 360Hz, 240Hz, 180Hz, 24", 27", 32", 4K, 2K (+ `ecrans-oled-ultrawide` de mission-gaming.md)
- Supports d'écrans : Bras simple, Bras double
- PC portables gaming : 50 par marque + 200 `portable-autres`
- Consoles et VR : PS5, PS4, PS3, Xbox, casques VR
- Manettes : Best-sellers, PS5, Xbox Series, à palettes, Mobile · Sticks arcade · Accessoires manettes : Grips, Strike Packs, Stations de recharge · Accessoires console
- Marques à faire apparaître (filtres, pas des objectifs) : écrans Zowie, AOC, Arozzi, ASRock ; manettes PlayStation, Xbox, Draw My Pad, PDP, ATK, GameSir.

**Le plus simple : réutilise le collecteur autonome existant.**
1. Copie ces 3 fichiers de `amazon-es-collecte-antigravity/` vers `amazon-es-collecte/` (sans modifier les originaux) :
   `collecte_gaming.py` → `collecte_gaming_copilot.py`, `collecte_bestsellers.py`, `regles_souris.py`.
2. Dans `collecte_gaming_copilot.py` : `OUTPUT_CSV`, `PROGRESS_FILE`, `REPORT_FILE` pointent vers `amazon-es-collecte/` ; `COPILOT_CSV` (le fichier de l'autre agent, relu avant chaque sous-menu pour éviter les doublons) devient `amazon-es-collecte-antigravity/fiches.csv` ; `STATE_FILE` devient `etat_gaming_copilot.json`.
3. Remplace `SECTIONS` par les sous-menus ci-dessus avec leurs objectifs, et pour chacun : URL Amazon.es « Los más vendidos » et « Novedades » de la sous-catégorie la plus proche, puis recherches précises en espagnol (ex. `monitor gaming 360hz`, `portatil gaming msi rtx`, `mando ps5`, `strike pack ps5`).
4. Remplace `MENU_RULES` et `CATEGORY_GATE` par des règles adaptées (ex. « 360hz » pour ecrans-360hz, « 27 pulgadas » ou 27" pour ecrans-27, « rtx 50 » pour pc-rtx-50, marque dans le titre pour portable-<marque>). Seuls les portables avec carte graphique dédiée comptent. Prends `regles_souris.py` comme modèle si une règle demande plus qu'une liste de mots (taille d'écran, fréquence en Hz).
5. Navigateur : un troisième, pour ne pas gêner Chrome (VS Code) et Edge (Cursor) → Playwright Firefox (`pw.firefox.launch`, après `python -m playwright install firefox`). Pas msedge.
6. Garde tout le reste du runner tel quel (reprise automatique, pause 15 min sur CAPTCHA ou contrôle qualité, fusion avant chaque enregistrement, réparation des fiches techniques, fenêtre Windows à l'arrêt).
7. Crée `amazon-es-collecte/lancer-collecte-copilot.bat` sur le modèle de `amazon-es-collecte-antigravity/lancer-collecte.bat`, lance-le dans sa propre fenêtre, vérifie que les premières fiches arrivent, puis rends la main : le script doit finir seul, sans surveillance.

Python : `cdiscount-scraper\.venv\Scripts\python.exe`.
