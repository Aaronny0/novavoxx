# Rapport de nettoyage et d'unification de la collecte — inventaire (passe 1)

**Statut : inventaire et plan uniquement. Rien n'a été déplacé, archivé ni supprimé.** Raison : ces dossiers contiennent des données uniques (≈ 5 Go hors Git), un processus externe commite en continu des lots de photos (voir AUDIT-COMPLET C2), et la base référence des images par chemin. Toute migration sans plan de reprise des références casserait des fiches produits.

## 1. Inventaire mesuré

| Élément | Fichiers | Taille | Suivi Git ? | Rôle (déduit) |
|---|---|---|---|---|
| `mda-collecte/` | ≈ 78 350 | n.m. | **oui** (76 465) | collecte « mda » : images + scripts |
| `hf-collecte/` | 1 741 | 1,8 Go | `data/` ignoré | collecte « hf » |
| `Tendance Parfums/` | 87 | 1,9 Go | à vérifier | sources parfums |
| `beautysuccess-collecte/` | 22 | 399 Mo | à vérifier | sources beauté |
| `gamecash-collecte/` | 9 | 257 Mo | à vérifier | sources gaming |
| `maxesport-collecte/` | 151 | 31 Mo | oui (raw + scripts) | sources e-sport |
| `amazon-es-collecte/` | 1 535 | n.m. (timeout) | partiel, `fiches*.csv`, `html/`, `images/` ignorés | collecte Amazon ES (+ `recollecte_images.py`, CSV de correction) |
| `amazon-es-collecte-antigravity/` | 7 | 181 Ko | oui | variante de scripts de collecte (gaming, bestsellers) |
| `cdiscount-scraper/` | 3 917 (dont `.venv`) | n.m. | `src`, `tests`, `config` suivis ; `.venv` non suivi | scraper Cdiscount + import Icecat |
| `apps/storefront/public/catalog/{amazon,mda,maxesport,emag}` | ≈ 51 200 | n.m. | **oui** | photos servies par la boutique |
| `scripts/*.mjs` | ≈ 25 scripts `sync-*`, `import-*`, `collect-*`, `mda-*`, `fix-*` | — | oui | synchronisation / import par source |
| Archives racine | `boutique_partie1.zip` (327 Mo), `boutique_partie2.zip` (305 Mo), `gamecash_top600.zip` (269 Mo) | 0,9 Go | `boutique_partie*.zip` ignorés ; `gamecash_top600.zip` non | sources compressées (probables doublons de dossiers) |
| Fichiers temporaires racine | `check.txt`, `kill_result.txt`, `ping_result.txt`, `procs.txt`, `raw_count.txt`, `status.txt`, `stop_result.txt`, `doublons-tendance-beautysuccess.csv`, `novavox-catalogue-par-categorie.pdf` | < 1 Mo | certains suivis | traces de session |
| `.git` | — | ≈ 3,1 Go (dont 1,01 Go de `tmp_pack_*`/`tmp_obj_*` orphelins) | — | historique 80 → 90+ commits, surtout images |

« n.m. » : non mesuré (parcours trop long) — à mesurer hors-ligne.

## 2. Architecture cible (à adapter, non créée)

```
catalog-ingestion/
  connectors/      une classe par source (CSV, XLSX, SFTP, API, collecteur web) — interface commune
  normalizers/     champs, prix/devises, catégories, textes, variantes
  validators/      données brutes, identifiants (GTIN/EAN, MPN), cohérence caractéristiques
  dedup/           score de confiance + journal de décisions (jamais de fusion automatique sur simple ressemblance de titre)
  jobs/            planification, reprise, rapports (créés/actualisés/ignorés/rejetés/doublons + motif)
  storage/         zone temporaire (staging) puis import validé ; purge des intermédiaires
  tests/  docs/
```
Provenance conservée : table de provenance par produit (source interne neutre `source_id`, URL d'origine, date de collecte). Les noms de plateformes ne servent plus qu'à des **valeurs de données**, pas à l'organisation du dépôt.

## 3. Plan par étapes (réversibles)

1. **Geler les écritures concurrentes** : arrêter / rediriger le processus de commits `Photos produits : lot-NN` (décision propriétaire).
2. **Extraire la logique unique** des scripts (`sync-amazon-es.mjs`, `enrich-amazon-es.mjs`, `fix-amazon-photos.mjs`, `import-*.mjs`, `recollecte_images.py`, `traducteur.py`, `cdiscount-scraper/src`) dans un tableau « fonction → doublon ? → à conserver ». Ne rien supprimer avant ce tableau.
3. **Créer `catalog-ingestion/`** avec l'interface connecteur ; porter d'abord un connecteur CSV, puis les autres, en gardant les anciens scripts jusqu'à parité testée (même sortie sur un échantillon).
4. **Médias** : choisir un stockage objet (S3 compatible / R2 / volume VPS + CDN), migrer les images par lots avec table de correspondance `ancien chemin → nouvelle URL` dans PostgreSQL, vérifier 100 % des références (`product_images`, 208 197 lignes) avant de retirer quoi que ce soit du dépôt.
5. **Historique Git** : après migration seulement, étudier `git filter-repo` sur une copie (opération destructive : sauvegarde + validation), et `git gc` pour purger le 1 Go de fichiers temporaires.
6. **Archivage** : zips et dossiers de sources → archive hors dépôt (disque externe / stockage objet), checksum conservé.

## 4. Inventaire avant / après
Avant : mesures ci-dessus. Après : à compléter à la fin de l'étape 6 (aucun changement à ce jour : 0 fichier archivé, 0 supprimé, 0 déplacé).

## 5. Économie potentielle (estimation, non réalisée)
`.git` : jusqu'à ≈ 1 Go immédiatement (fichiers temporaires orphelins, sûr après vérification qu'aucun `git` n'est en cours) puis ≈ 2 Go supplémentaires après retrait des images de l'historique. Archives racine : ≈ 0,9 Go.
