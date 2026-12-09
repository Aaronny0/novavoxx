# Collecte NOVAVOX sur Amazon.es

Collecte séquentielle des produits physiques correspondant aux catégories NOVAVOX. Le périmètre et les recherches Amazon.es approuvées sont décrits dans `..\plan.md`. La source généraliste des 902 meilleures ventes est abandonnée.

## Découvrir les produits

Après validation du périmètre et des recherches dans `plan.md`, générer la liste de candidats depuis Amazon.es :

```powershell
.\cdiscount-scraper\.venv\Scripts\python.exe .\amazon-es-collecte\collecte.py --discover
```

Le script retient jusqu'à 10 résultats par code avec un prix affiché sur la page de recherche. Les ASIN déjà présents dans `fiches.csv` sont ignorés pour préserver les fiches historiques et leurs images. La source créée, `novavox_targets.csv`, utilise les codes NOVAVOX dans `categorie`.

## Lancer ou reprendre la collecte

```powershell
.\cdiscount-scraper\.venv\Scripts\python.exe .\amazon-es-collecte\collecte.py --all-remaining --start 0 --end 600
```

`--end` est un index exclusif. Ce dossier traite uniquement les lignes 0 à 599 (`laptops` à `cooking`) ; les lignes 600 à 1209 sont attribuées à l'autre agent dans son dossier séparé. Le collecteur conserve les colonnes existantes, enregistre et vide chaque ligne immédiatement, et ignore les produits déjà réussis avec le même ASIN et code de catégorie. Les produits numériques, les appareils Amazon Kindle/Echo/Fire TV/Ring/Blink, et les pages sans prix sont écartés avec `statut=ignore`. Le prix est vérifié sur la fiche produit elle-même.

La destination par défaut est Madrid `28001`, réglée depuis une page produit. Les pauses de 1,5 à 3,5 secondes, la pause longue tous les 20 produits et la règle CAPTCHA (pause de 60 secondes ; arrêt du lot après trois CAPTCHA consécutifs) sont conservées. Aucun mécanisme de contournement n'est utilisé.

Pour traiter un lot manuel :

```powershell
.\cdiscount-scraper\.venv\Scripts\python.exe .\amazon-es-collecte\collecte.py --collect --start 0 --limit 30
```

Pour rejouer les HTML sans navigateur :

```powershell
.\cdiscount-scraper\.venv\Scripts\python.exe .\amazon-es-collecte\collecte.py --replay
```

Le rejeu conserve les lignes historiques qui ne relèvent pas de la source NOVAVOX.

## Fichiers

- `novavox_targets.csv` : candidats issus des recherches validées.
- `fiches.csv` : sortie conservée, séparateur `;`, UTF-8 BOM, mêmes 21 colonnes.
- `html\{asin}.html` : HTML brut des fiches traitées.
- `images\{asin}_{n}.{extension}` : images vérifiées par signature binaire.
- `..\plan.md` : catégories, recherches proposées et critères.
- `..\progression.md` : progression par lots et catégories NOVAVOX.
- `..\rapport.md` : rapport de couverture produit en fin de run.

Les anciennes fiches restent conservées dans `fiches.csv`, `html/` et `images/`. Les champs absents restent vides ; aucune valeur n'est inventée.
