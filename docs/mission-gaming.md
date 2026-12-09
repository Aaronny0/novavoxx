# Mission Gaming & Informatique — Amazon.es

À lancer **après** la fin des collectes Top 100 par catégorie des deux agents (décision du 08/12).
Source : Amazon.es uniquement. Livraison : Madrid 28001.

## Principe : une fiche, plusieurs sous-menus

Les sous-menus de la boutique (ex. « Claviers 75 % », « Souris sans fil », « Écrans 27" ») sont des **filtres**, pas des rayons séparés.
Un produit n'est collecté **qu'une fois** (aucun ASIN en double), puis rangé dans **tous** les sous-menus qui lui correspondent
d'après sa fiche (titre, fiche technique, points clés).

- Colonne `categorie` : le code de rayon NOVAVOX (tableaux ci-dessous).
- Colonne `source` : `menu=<sous-menu>,<sous-menu>…|rang=<N>` (N = rang dans la page Amazon d'où vient le produit).
  Exemple : `menu=claviers-magnetiques,claviers-75,claviers-iso-fr|rang=12`.
- L'objectif d'un sous-menu est atteint quand ce nombre de fiches `ok` porte ce sous-menu.
- Les menus « Marques » sont des filtres sur la marque : ils ne sont pas des objectifs, sauf pour les PC portables (voir plus bas).

## Où chercher, dans cet ordre

1. Les classements « Los más vendidos » de la sous-catégorie Amazon la plus proche (pages 1 et 2).
2. « Novedades más populares » de la même catégorie.
3. La recherche Amazon.es (`/s?k=…`) avec des mots-clés précis (ex. `teclado magnético 75%`, `ratón zurdo gaming`), dans l'ordre affiché.
Noter la source utilisée dans progression.md.

## Règles (inchangées)

1. Exclure : appareils et marques Amazon (Kindle, Echo, Fire, Ring, Blink, Amazon Kids, Amazon Basics / Essentials), sans prix,
   sans photo, en rupture, livraison > 3 semaines, hors sujet pour le sous-menu.
2. Aucun doublon : sauter tout ASIN présent dans `amazon-es-collecte/fiches.csv` **ou** `amazon-es-collecte-antigravity/fiches.csv`
   (l'autre agent écrit en parallèle : relire son fichier avant chaque sous-menu). Un ASIN déjà présent peut quand même compter
   pour un sous-menu : ajouter ce sous-menu à sa colonne `source` au lieu de le recollecter.
3. Même format qu'avant dans son propre dossier : `fiches.csv` (séparateur `;`, mêmes colonnes), `html/<ASIN>.html`, `images/<ASIN>/`.
4. Pour chaque produit : titre, prix, marque, toutes les photos en grand, fiche technique complète (« Detalles del producto »,
   « Información técnica »), points clés. Rien d'inventé : un champ absent reste vide. Aucun avis client.
5. Un sous-menu à la fois ; mettre à jour progression.md après chacun (fiches ok / objectif / ignorées et raisons / sources).
6. « terminé » seulement à l'objectif atteint ; « épuisé » si toutes les sources sont vides, avec la raison.
7. CAPTCHA ou erreur : pause, un nouvel essai, sinon `statut=erreur` et produit suivant.
8. À la fin : rapport.md avec, par sous-menu, collectés / objectif / ignorés et raisons.

---

## PARTIE COPILOT — dossier `amazon-es-collecte/`

### Écrans — `monitors` — objectif total 1 000

| Sous-menu (`source`) | Objectif |
|---|---:|
| `ecrans-best-sellers` | 100 |
| `ecrans-360hz` | 100 |
| `ecrans-240hz` | 100 |
| `ecrans-180hz` | 100 |
| `ecrans-24` | 100 |
| `ecrans-27` | 100 |
| `ecrans-32` | 100 |
| `ecrans-4k` | 100 |
| `ecrans-2k` | 100 |
| `ecrans-oled-ultrawide` (OLED, incurvés, ultra-larges) | 100 |

Marques à faire apparaître (filtres) : Zowie, AOC, Arozzi, ASRock, en plus des grandes marques.
Les fiches `monitors` déjà collectées comptent : les ranger dans leurs sous-menus.

### Supports d'écrans — `monitor-arms` — 200

| `bras-simple` | 100 | · | `bras-double` | 100 |
|---|---:|---|---|---:|

### PC portables gaming — `laptops` — objectif 650

50 par marque (sous-menu `portable-<marque>`) :
`msi`, `acer` (hors Predator : Nitro…), `predator`, `hp-victus` (HP gaming), `hp-omen`, `alienware`, `razer`, `asus` (ROG, TUF), `lenovo` (Legion, LOQ).
Puis **200** en plus (sous-menu `portable-autres`) : Gigabyte / Aorus, Dell G, Medion Erazer, Samsung, etc., en couvrant les cartes
RTX 5050 → 5090, les écrans 144 → 240 Hz et les tailles 15" à 18".
Seuls les portables gaming (carte graphique dédiée) comptent pour ces sous-menus.

### PC gaming montés (unités centrales) — `gaming-pc` — objectif 300

| `pc-best-sellers` | 100 |
|---|---:|
| `pc-rtx-50` | 100 |
| `pc-rx-9000` | 100 |

### Consoles et VR — objectif 200

| Rayon | Sous-menu | Objectif |
|---|---|---:|
| `playstation` | `console-ps5` (consoles et packs PS5, PS5 Pro, Slim) | 60 |
| `playstation` | `console-ps4` | 30 |
| `playstation` | `console-ps3` (reconditionnées acceptées) | 15 |
| `xbox` | `console-xbox` (Series X, Series S, One) | 45 |
| `vr-headsets` | `casques-vr` (Meta Quest, PS VR2, Pico, accessoires VR) | 50 |

### Manettes — `controllers` — 100 par sous-menu

`manettes-best-sellers`, `manettes-ps5`, `manettes-xbox-series`, `manettes-palettes`, `manettes-mobile`, `sticks-arcade`,
`grips-manettes`, `strike-packs`, `stations-recharge`, `accessoires-console` (rayon `console-accessories`).
Marques à faire apparaître : PlayStation, Xbox, Draw My Pad, PDP, ATK, GameSir.

---

## PARTIE ANTIGRAVITY — dossier `amazon-es-collecte-antigravity/`

### Claviers — `keyboards` (gaming et mixtes) — 50 par sous-menu, au moins 200 claviers

- Type : `claviers-best-sellers`, `claviers-magnetiques`, `claviers-mecaniques`, `claviers-sans-fil`, `claviers-blancs`, `barebones`
- Format : `claviers-iso-fr`, `claviers-65`, `claviers-75`, `claviers-tkl`, `claviers-fullsize`, `paves-numeriques`, `claviers-low-profile`
- Rayon `keyboard-accessories` : `keycaps`, `switches`, `pieces-clavier`, `outils-clavier`, `grips-clavier`, `repose-poignets-clavier`, `cables-clavier`

Marques : Wooting, FGG, Keychron, MCHOSE, MonsGeek, Razer, Wraith, Royal Kludge, SteelSeries.

### Souris — `mice` — 50 par sous-menu, au moins 200 souris

- Type : `souris-best-sellers`, `souris-4k-8k`, `souris-sans-fil`, `souris-magnetiques`, `souris-ultra-legeres`, `souris-magnesium`, `souris-blanches`
- Forme : `souris-symetriques`, `souris-ergonomiques`, `souris-gaucher`, `souris-fingertip`, `souris-claw-grip`, `souris-mini`
- Rayon `mouse-accessories` : `dongles-souris`, `grips-souris`, `modding-souris`, `repose-poignets-souris`, `mouse-bungees`,
  `patins-verre`, `patins-ptfe`, `manchettes-gaming`

Marques : ATK, VXE, Pulsar, WLMouse, Lamzu, Keychron, MCHOSE, Razer, Logitech.

### Tapis de souris — `mousepads` — 200

`tapis-control`, `tapis-speed`, `tapis-xl-xxl` (bureau entier), `tapis-verre-hybride` : 50 chacun.

### Streaming — `streaming` — 50 par sous-menu

`streaming-best-sellers`, `webcams`, `cartes-acquisition`, `eclairage-streaming`, `micros`, `mousses-acoustiques`, `stream-decks`, `supports-micro`.
Marques : Fifine, Streamplify, Beacn, AVerMedia, Endgame Gear, Elgato, SteelSeries.

### Sièges et bureaux — 50 par sous-menu

- Rayon `gaming-chairs` : `sieges-best-sellers`, `sieges-cuir`, `sieges-tissu`, `sieges-ergonomiques`, `sieges-similicuir`, `sieges-xl`
- Rayon `gaming-desks` : `bureaux-best-sellers`, `bureaux-assis-debout`
- Rayon `chair-accessories` : `coussins`, `roues`, `verins`, `repose-pieds`, `kits-nettoyage-siege`
- Rayon `desk-accessories` : `accessoires-bureaux`

Marques : Arozzi, REKT, DXRacer, Cougar, Noblechairs.

### Accessoires casques et IEM — `headset-accessories` — 50

`supports-casque` (50).

---

## Avant l'import en boutique (NOVAVOX)

Codes de rayon nouveaux à créer dans le catalogue avant la synchro :
`monitor-arms`, `vr-headsets`, `controllers`, `console-accessories`, `keyboards`, `keyboard-accessories`, `mice`,
`mouse-accessories`, `mousepads`, `streaming`, `gaming-chairs`, `gaming-desks`, `chair-accessories`, `desk-accessories`,
`headset-accessories`. Les sous-menus seront créés à partir de la colonne `source`.
