Nouvelle mission, qui remplace ta collecte Amazon (Copilot la reprend : ne touche plus aux dossiers `amazon-es-collecte*/`).

Collecte **tous les produits de https://maxesport.gg, sans en laisser un seul**. Fais le travail toi-même, sans sous-agents.

## Le site
C'est une boutique Shopify :
- liste complète en JSON : `https://maxesport.gg/products.json?limit=250&page=1` (puis page=2… jusqu'à une page vide) ;
- contrôle : les fichiers `sitemap_products_*.xml` cités dans `https://maxesport.gg/sitemap.xml` (environ 4 834 produits le 10/12/2026) ;
- collections : `https://maxesport.gg/collections.json?limit=250`, puis `/collections/<handle>/products.json?limit=250&page=N` ;
- la fiche technique n'est pas dans le JSON : elle se lit sur la page `https://maxesport.gg/products/<handle>`.

Respecte `robots.txt` (ni panier, ni commande, ni compte).

## Étapes
1. **Inventaire** : récupère le JSON complet et les sitemaps, réunis les deux sans doublon dans `maxesport-collecte/inventaire.jsonl`. Un produit présent dans un sitemap mais absent du JSON se récupère par `/products/<handle>.json`.
2. **Détail** : pour chaque produit de l’inventaire, lis sa page (fiche technique, EAN, disponibilité), télécharge toutes ses photos en taille d’origine dans `maxesport-collecte/images/<handle>/`, et enregistre-le dans `maxesport-collecte/maxesport_data/products.jsonl`.

## Format : une ligne JSON par produit
`id` (identifiant Shopify), `handle`, `url`, `title`, `vendor`, `product_type`, `tags`, `collections`, `body_html`, `specs` (objet « libellé » : « valeur »), `ean`, `variants` (toutes, avec `id`, `title`, `sku`, `barcode`, `price` en euros, `compare_at_price`, `available`, `grams`), `options`, `images` (liste d'URL), `images_locales`, `collecte_le`.

Rien d'inventé : un champ absent reste vide. Aucun avis client.

## Règles
- Tous les produits comptent, y compris en rupture de stock, et ceux déjà dans la boutique (`docs/reprise/maxesport_deja_en_boutique.txt`) : leurs prix et stocks doivent être rafraîchis.
- Reprise automatique : un produit déjà enregistré n'est pas refait.
- Environ une requête par seconde. En cas d'erreur 429 ou de blocage : pause de 5 min, jamais de contournement.

## Terminé seulement quand
- chaque produit des sitemaps et du JSON est dans `products.jsonl` ;
- chaque échec est listé dans `maxesport-collecte/manquants.csv` avec sa raison, après 3 essais ;
- `maxesport-collecte/rapport.md` donne : produits trouvés, collectés, manquants, photos téléchargées, total par marque et par collection.

N'importe rien en base, ne déploie rien, ne commite rien : Claude Code s'en charge.
