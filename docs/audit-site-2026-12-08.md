# Audit du site NOVAVOX — 8 décembre 2026

Parcours testés en local (boutique sur le port 3001, API et base locales), avec un compte client de test
et une commande de test (NV-261208-299763, paiement simulé). Le site en ligne (novavoxx.vercel.app)
n'a pas d'API : c'est une vitrine en lecture seule, donc tout ce qui suit « ne marche pas » en ligne
tant que l'API et la base ne sont pas hébergées.

## 1. Corrigé pendant l'audit (pas encore poussé sur GitHub)

| Problème | Effet | Correction |
|---|---|---|
| Réservation de stock appliquée aux produits « sur commande » | **Aucun des 2 201 produits importés ne pouvait être commandé** (« Stock insuffisant ») | `apps/api/src/modules/inventory/inventory.service.ts` : pas de réservation pour les modes DROPSHIP et MADE_TO_ORDER |
| Bouton « Ajouter aux favoris » | Le clic envoyait une **suppression** : la liste restait vide | `apps/storefront/src/hooks/use-wishlist.ts` : ajout ou retrait décidé au moment du clic |
| Import Amazon interrompu par des coupures de l'API locale | Imports et captures qui plantent | `scripts/sync-amazon-es.mjs` : nouvelles tentatives automatiques |

Vérifié après correction : panier → commande → paiement de test → « Paiement confirmé » ; ajout aux favoris → produit visible dans « Mes favoris ».

## 2. Ce qui fonctionne en local

- Ajout au panier, tiroir panier, « Voir le panier », page panier, code promo (champ présent).
- Tunnel de commande sur une page (identification, adresse, livraison, paiement), commande invité possible.
- Inscription, connexion, espace client (tableau de bord, commandes, adresses, profil, sécurité, retours, avis, notifications).
- Favoris (après correction), recherche avec filtres, tri par popularité dans les rayons.
- Formulaire de contact branché sur l'API.

## 3. Bloquant pour vendre en ligne

1. **Pas d'API ni de base en ligne** : il faut les héberger (ex. Railway / Render + Postgres hébergé).
2. **Aucun vrai paiement** : le code ne contient que le prestataire « paiement de test ». Stripe / Redsys / PayPal / Bizum sont à développer.
3. **Aucun e-mail envoyé** : `MAIL_TRANSPORT` n'accepte que `log` (confirmations de commande, mot de passe oublié, vérification d'e-mail seulement écrites dans le journal). Un vrai service d'envoi est à brancher.

## 4. Tunnel de commande — à adapter à l'Espagne

- **Marché par défaut = France** : à la commande, les pays proposés sont France et Monaco, TVA 20 %. Le marché Espagne (IVA 21 %) existe mais n'est pas celui par défaut.
- **Pas de DNI / NIE / NIF** (ni à la commande, ni dans le profil, ni pour la facture).
- **Province facultative** : obligatoire en Espagne ; la liste des 52 provinces serait préférable.
- **Canaries, Ceuta, Melilla** : pas d'IVA (IGIC / IPSI) — non gérés (zone Espagne unique à 21 %).
- **Téléphone** : exemple au format français (+33).
- **Transporteurs fictifs** : « Livraison standard (démo) », « demo-carrier ».
- **Suivi de commande invité** : « Suivre une commande » du pied de page exige un compte.
- Tunnel sur une seule page : à découper en étapes (identité → adresse → livraison → récapitulatif → paiement) si souhaité.

## 5. Pages et contenus

| Page | État |
|---|---|
| Mentions légales (Aviso legal) | vide — « À compléter » |
| Conditions générales de vente | vide — « À compléter » |
| Confidentialité (RGPD / LOPDGDD) | vide — « À compléter » |
| Livraison | 3 lignes |
| À propos | 3 lignes |
| FAQ | rédigée (environ 3 600 caractères) |
| Retours / rétractation 14 jours | **absente** (le lien « Retours » mène à « Livraison ») |
| Garantie légale (3 ans en Espagne) | absente |
| Politique de cookies + bandeau | absents |

## 6. Pied de page et en-tête

- E-mail de contact fictif : `support@novavox.local`.
- Paiements : « Carte (paiement de test) », aucun logo (Visa, Mastercard, PayPal, Bizum…), aucun transporteur.
- Réseaux sociaux : « Comptes officiels à venir ».
- Bandeaux visibles du client : « Environnement de démonstration », « Livraison offerte dès 60 € (configuration démo) ».
- Menu principal : seulement Électronique, Mode, Maison, Beauté. **Électroménager, Jardin, Bricolage, Sport, Jeux vidéo, Jouets, Bébé, Auto n'y sont pas** (accessibles seulement via « Acheter par catégorie »).
- Vignettes de catégories sans image (une lettre à la place) sur l'accueil.

## 7. Catalogue

- Titres et descriptions des produits Amazon en espagnol sur le site français.
- Marques en double dans les filtres : « Bosch », « Bosch Hausgeräte », « Bosch Electrodomésticos », « BSH Hausgeräte GmbH » ; marque « Genérico ».
- 29 PC portables non publiés (processeur absent de la fiche).

## 8. Non testé

- Affichage mobile, paiement refusé / abandonné, retours, avis, mot de passe oublié, administration.

## 9. Informations à fournir par NOVAVOX

- Société : raison sociale, NIF/CIF, siège, registre du commerce, e-mail et téléphone du service client.
- Paiement : prestataire(s) et compte(s) (Stripe, Redsys, PayPal, Bizum), cartes à afficher.
- Livraison : transporteurs, délais, tarifs, seuil de gratuité, zones (Péninsule, Baléares, Canaries, Ceuta, Melilla).
- Retours : délai (14 jours minimum), frais de retour, adresse de retour.
- Hébergement de l'API et de la base (choix du service).
