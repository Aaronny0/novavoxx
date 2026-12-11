# ⚠️ IMPORTANT — Photos des produits

## État : ✅ terminé le 11/12/2026

- Produits avec plusieurs photos : **19 180** sur 19 981 (références `HF-…`).
- Produits avec une seule photo : 801.
- Photos ajoutées : 72 344 (9 en échec).

Il n'y a plus rien à faire.

## Rappel

- Les autres vues viennent du jeu de données `McAuley-Lab/Amazon-Reviews-2023` sur Hugging Face.
- Les photos sont dans `apps/storefront/public/catalog/hf/` (non suivi par git).
- Usage **local uniquement** : ces photos ne doivent pas être mises en ligne.
- Relancer le script relit les 73 Go de fichiers sources :

```powershell
node --env-file=.env hf-collecte/photos.mjs
```
