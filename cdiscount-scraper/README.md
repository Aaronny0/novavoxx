# Scraper Catalogue Cdiscount

Outil modulaire en Python et Playwright pour explorer les catégories publiques de Cdiscount, extraire les fiches produits structurées, télécharger et vérifier les images, stocker le catalogue dans SQLite et l'exporter en JSON / CSV.

---

## 1. Prérequis et installation (Windows)

1. **Python 3.12+** installé sur Windows.
2. Ouvrir un terminal **PowerShell** dans le dossier `cdiscount-scraper` :
   ```powershell
   cd cdiscount-scraper
   ```
3. Créer l'environnement virtuel (si ce n'est pas déjà fait) :
   ```powershell
   python -m venv .venv
   ```
4. Installer les dépendances Python et le navigateur Chromium :
   ```powershell
   .\.venv\Scripts\pip.exe install -r requirements.txt
   .\.venv\Scripts\playwright.exe install chromium
   ```
5. Vérifier que tout est prêt :
   ```powershell
   .\.venv\Scripts\python.exe scraper.py check-install
   ```

---

## 2. Configuration

Copiez le fichier `.env.example` vers `.env` si vous souhaitez personnaliser les réglages :

```powershell
Copy-Item .env.example .env
```

Paramètres principaux dans `.env` :
- `HEADLESS=false` : laisse Chromium en mode fenêtré (recommandé : le mode headless reçoit souvent une erreur HTTP 403 sur Cdiscount).
- `REQUEST_DELAY_SECONDS=2.5` : pause en secondes entre deux pages produits.
- `MAX_CONSECUTIVE_ERRORS=5` : arrêt automatique si 5 erreurs consécutives surviennent.
- `NAVIGATION_TIMEOUT_MS=30000` : délai maximal d'attente par page (en millisecondes).

---

## 3. Démarrage rapide (tester sur 5 produits)

1. **Tester la connexion au site** :
   ```powershell
   .\.venv\Scripts\python.exe scraper.py test-connection
   ```
2. **Collecter 5 produits de test (avec images)** :
   ```powershell
   .\.venv\Scripts\python.exe scraper.py collect --limit 5
   ```
3. **Exporter les données en JSON et CSV (ouvrable dans Excel)** :
   ```powershell
   .\.venv\Scripts\python.exe scraper.py export --format json
   .\.venv\Scripts\python.exe scraper.py export --format csv
   ```
4. **Générer le rapport de collecte** :
   ```powershell
   .\.venv\Scripts\python.exe scraper.py report
   ```

---

## 4. Commandes disponibles

| Commande | Description |
| :--- | :--- |
| `scraper.py check-install` | Vérifie Python, les bibliothèques et la base SQLite. |
| `scraper.py test-connection` | Teste l'ouverture de la page d'accueil Cdiscount. |
| `scraper.py list-categories` | Découvre et enregistre les catégories du menu principal. |
| `scraper.py inspect-category --url <URL> --limit 10` | Liste les URLs produits d'une catégorie sans tout télécharger. |
| `scraper.py inspect-product --url <URL>` | Affiche l'extraction JSON d'une fiche produit sans l'enregistrer. |
| `scraper.py collect --url <URL> --limit 20 --max-pages 3` | Collecte une catégorie limitée dans SQLite + télécharge les images. |
| `scraper.py collect --url <URL> --refresh` | Met à jour les produits déjà présents en base. |
| `scraper.py export --format json --category "Informatique"` | Exporte en JSON (filtrage optionnel par catégorie). |
| `scraper.py export --format csv` | Exporte en CSV compatible Excel (`UTF-8 BOM`, séparateur `;`). |
| `scraper.py stats` | Affiche les statistiques de la base SQLite. |
| `scraper.py report` | Génère un rapport Markdown dans `data/exports/rapport_collecte.md`. |

---

## 5. Emplacement des données et des images

- **Base SQLite** : `data/database/cdiscount.db`
- **Exports JSON / CSV et rapports** : `data/exports/` (`catalogue.json`, `catalogue.csv`, `rapport_collecte.md`)
- **Journaux d'exécution** : `data/logs/scraper.log`
- **Images produits** : `images/products/<IDENTIFIANT_PRODUIT>/` (`main.jpg`, `image_001.jpg`, etc.)

---

## 6. Lancer les tests automatisés

```powershell
.\.venv\Scripts\pytest.exe -v
```

---

## 7. Résolution des erreurs courantes

- **« `python` n'est pas reconnu » ou erreur Microsoft Store** : utilisez directement `.\.venv\Scripts\python.exe` dans le dossier `cdiscount-scraper`.
- **Erreur HTTP 403 ou blocage** : vérifiez que `HEADLESS=false` est bien conservé dans `.env`. Si un CAPTCHA ou une limitation d'accès apparaît, le scraper s'arrête automatiquement ; attendez avant de relancer avec `--limit` réduit et `REQUEST_DELAY_SECONDS` plus élevé.
- **Reprise après interruption** : relancez simplement la même commande `collect` — les produits déjà enregistrés sont ignorés par défaut (sauf si `--refresh` ou `--no-resume` est utilisé).

---

## 8. Limites connues

- Le mode `headless=True` de Chromium déclenche une réponse HTTP 403 sur Cdiscount ; le mode fenêtré (`headless=False`) est utilisé par défaut.
- Les blocs *Présentation du produit* et *Descriptif technique* sont hydratés à la demande dans le navigateur : Playwright doit cliquer sur leurs `<summary>` et sur *« Voir plus d'informations »* pour obtenir la fiche complète.
- Les classes CSS générées (`sc-*`) ne sont pas utilisées par les extracteurs car elles peuvent changer à chaque mise à jour du site.
