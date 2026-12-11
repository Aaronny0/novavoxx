Nouvelle mission : collecte **tous les articles de https://www.mda-electromenager.com/fr/**, sans en laisser un seul. Tu travailles seul, sans sous-agents. La mission MaxEsport passe à Copilot : arrête ton collecteur MaxEsport et ne touche plus à `maxesport-collecte/`.

## Le site
- Liste complète : `https://www.mda-electromenager.com/sitemap.xml`, URL contenant `/fr/a/` (environ 9 484 articles le 10/12/2026).
- Respecte `robots.txt` : pas d'URL avec `?param=`, pas de `/fr/api/` ni `/api-v2/`, pas de panier ni de compte, pas de PDF.
- Environ une requête par seconde. En cas d'erreur 429, de blocage ou de CAPTCHA : pause de 5 min, jamais de contournement.

## Ce qu'il faut faire
Écris **un seul script Node**, `mda-collecte/collecte.mjs` (Node est installé, n'installe rien), qui :
1. lit le sitemap et enregistre la liste dans `mda-collecte/inventaire.txt` ;
2. lit chaque page article (regarde d'abord les données JSON-LD de la page) et ajoute une ligne JSON dans `mda-collecte/products.jsonl` : `url`, `reference`, `ean`, `titre`, `marque`, `categorie` (fil d'Ariane complet), `prix`, `prix_barre`, `disponibilite`, `description`, `caracteristiques` (objet « libellé » : « valeur »), `images`, `images_locales`, `collecte_le` ;
3. télécharge toutes les photos en grand dans `mda-collecte/images/<nom-de-l-article>/` ;
4. reprend là où il s'est arrêté si on le relance ;
5. écrit sa progression dans `mda-collecte/journal.log` et les échecs (après 3 essais) dans `mda-collecte/manquants.csv`.

Rien d'inventé : un champ absent reste vide. Aucun avis client.

## Lancement
Ton terminal intégré mélange l'affichage : ne lis pas sa sortie. Teste sur 5 articles, vérifie le résultat en lisant `products.jsonl`, puis lance la collecte complète dans une fenêtre séparée :
`Start-Process node -ArgumentList "mda-collecte/collecte.mjs" -WorkingDirectory "C:\Users\PC\Documents\novavoxx"`
Suis l'avancement en lisant `journal.log`.

N'importe rien en base, ne déploie rien, ne commite rien : Claude Code s'en charge.
