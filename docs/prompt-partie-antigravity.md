Exécute la **PARTIE ANTIGRAVITY** de `mission-gaming.md` (à la racine du projet nivora) dans le dossier `amazon-es-collecte-antigravity/`. Lis d'abord tout ce fichier : principe « une fiche, plusieurs sous-menus », ordre des sources, règles 1 à 8.

**Le collecteur est déjà écrit et autonome : ne le réécris pas.**
`amazon-es-collecte-antigravity/collecte_gaming.py` :
- reprend où il en est (fiches.csv + etat_gaming.json) ;
- fait une pause de 15 min puis reprend seul sur CAPTCHA, contrôle qualité ou plantage ;
- fusionne avec fiches.csv avant chaque enregistrement (un autre collecteur écrit dans le même fichier) ;
- répare les fiches techniques mal lues depuis html/ ;
- trie les souris avec `regles_souris.py` (sous-catégories dans `docs/souris-sous-categories.md`) ;
- affiche une fenêtre Windows quand il s'arrête.

Ses sous-menus sont exactement ceux du menu de la boutique : claviers, souris, tapis, streaming, sièges, bureaux, supports de casque.

**Un collecteur lancé depuis VS Code (Copilot) tourne déjà sur les souris** (`collecte_gaming.py --section mice`). Ne l'arrête pas et ne le relance pas.

À faire :
1. Lance, dans sa propre fenêtre, tout sauf les souris :
   `amazon-es-collecte-antigravity\lancer-collecte.bat --exclure mice`
   (navigateur Edge par défaut ; le collecteur VS Code utilise Chrome).
2. Vérifie dans la première minute que de nouvelles pages arrivent dans `amazon-es-collecte-antigravity\html\` et que `debug\erreurs.log` ne grossit pas. Ensuite, rends la main : le script finit seul.
3. Quand le collecteur VS Code des souris sera arrêté (plus aucun process `python.exe` avec `--section mice`), lance
   `amazon-es-collecte-antigravity\lancer-collecte.bat --section mice`
   pour reclasser les souris déjà collectées dans les bonnes sous-catégories et compléter chaque sous-menu jusqu'à 50.
   Tu peux le programmer : une boucle PowerShell cachée qui attend la fin de ce process puis lance la commande.
4. Si un problème de code apparaît (erreur répétée dans `debug\erreurs.log`, sous-menu marqué « erreur »), corrige `collecte_gaming.py` ou `regles_souris.py`. Arrête et relance seulement le collecteur Edge (celui que tu as lancé), jamais celui de VS Code.

Suivi : `progression.md` (fiches ok / objectif par sous-menu), `rapport.md` à la fin.
Python : `cdiscount-scraper\.venv\Scripts\python.exe`.
