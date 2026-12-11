Tu reprends **seul** toute la collecte Amazon.es de ce projet : la tienne et tout ce que Kiro, Cursor et Antigravity n'ont pas fini. Tu ne collectes pas toi-même : tu lances **4 sous-agents en parallèle** et tu les supervises jusqu'au bout.

Deux phases, dans cet ordre. **Ne commence pas la phase 2 avant d'avoir fini la phase 1.**

## À lire d'abord
- `plan.md` : critères de sélection et recherche Amazon.es en espagnol pour chaque code de catégorie.
- `progression.md` et `amazon-es-collecte/bestseller_collect.py` : ton collecteur de best-sellers.
- `docs/mission-gaming.md` et `docs/souris-sous-categories.md` : règles de la phase 2.
- `amazon-es-collecte/progression_gaming.md` et `amazon-es-collecte-antigravity/progression.md`.

Les deux dossiers de collecte sont maintenant à toi. Plus personne d'autre n'y écrit.

## Préparation
1. Les `fiches.csv` ne sont pas dans git. S'ils manquent, ne repars pas de zéro : les nombres ci-dessous font foi (ils indiquent ce qui reste à collecter).
2. Doublons interdits : tout ASIN de `docs/reprise/asins_connus.txt` (déjà en boutique) ou d'un `fiches*.csv` existant.
3. Si Python manque : installe Python 3.12, crée `cdiscount-scraper\.venv`, installe `cdiscount-scraper\requirements.txt`, `playwright`, `beautifulsoup4`, puis `python -m playwright install chromium firefox`.
4. Adapte les collecteurs : liste de catégories en argument, nombre restant à collecter, fichier de sortie et fichier d'état propres à chaque agent, lecture de `asins_connus.txt`. `bestseller_collect.py` ne connaît que 13 catégories : ajoute les autres (URL « Los más vendidos » de la sous-catégorie Amazon, puis « Novedades », puis la recherche indiquée dans `plan.md`).
5. Teste avec 2 produits avant de lancer les 4.

## PHASE 1 (prioritaire) : best-sellers par catégorie, jusqu'à 100 produits chacune
8 493 produits dans 95 catégories. Le nombre après chaque code = ce qui reste à collecter.
Fichiers : dossier `amazon-es-collecte/`, `fiches_bs_agent<N>.csv`, code de la catégorie dans la colonne `categorie`.

- **Agent 1 (2 167)** : desktops 37, tablets 86, printers 90, components 90, storage 90, networking 91, refurbished-computing 83, phone-accessories 90, smartwatches 90, landline-phones 90, refurbished-phones 65, home-cinema 90, speakers 92, dj 90, projectors 91, photo-video 90, music-instruments 91, nintendo 91, merchandise 90, refurbished-games 90, vacuums 90, breakfast 90, small-kitchen-appliances 90, personal-care 90, ironing-sewing 90
- **Agent 2 (2 072)** : appliance-parts 89, decor 90, lighting 91, rugs 90, home-linen 90, sofas 91, chairs 90, bedroom 90, bathroom-furniture 90, office-storage 90, mattresses 90, bed-bases 91, duvets-pillows 90, bed-linen 90, beds 90, mattress-toppers 90, pools-spas 90, barbecue 90, garden-furniture 90, garden-power-tools 90, watering 90, shade 90, gardening 90
- **Agent 3 (2 170)** : pets 90, garden-sheds 90, garden-decor 90, outdoor-lighting 90, heating 90, air-conditioning 90, tools 90, site-equipment 95, workshop 90, joinery 91, smart-home 91, bathroom-plumbing 90, kitchen-plumbing 91, electrical 90, paint-flooring 90, outdoor-toys 91, construction-toys 90, board-games 90, dolls-plush 90, pretend-play 90, creative-play 90, bar-games 90, baby-toys 90, strollers 91
- **Agent 4 (2 084)** : car-seats 90, nursery 90, baby-feeding 91, baby-safety 91, baby-bath 90, baby-travel 91, diapers 90, maternity 90, baby-clothes 93, cycling 90, urban-mobility 91, jewelry 95, luggage 90, car-parts 90, tyres 90, vehicles 90, car-care 90, roof-racks 90, car-tools 90, car-equipment 90, moto-equipment 92, car-electronics 90, camper 90

Les autres catégories ont déjà leurs best-sellers : ne les refais pas.

## PHASE 2 : Mission Gaming (3 487 produits)

### Dossier `amazon-es-collecte-antigravity/` (`fiches_agent<N>.csv`, collecteur `collecte_gaming.py`)
- **Agent 1 (251)** : souris-magnesium 23, souris-claw-grip 13, souris-mini 15, dongles-souris 50, grips-souris 50, modding-souris 50, repose-poignets-souris 50
- **Agent 2 (250)** : mouse-bungees 50, patins-verre 50, patins-ptfe 50, manchettes-gaming 50, supports-casque 50
- **Agent 3 (244)** : sieges-cuir 50, sieges-tissu 16, sieges-ergonomiques 1, sieges-similicuir 5, sieges-xl 22, bureaux-best-sellers 50, bureaux-assis-debout 50, accessoires-bureaux 50
- **Agent 4 (250)** : coussins 50, roues 50, verins 50, repose-pieds 50, kits-nettoyage-siege 50

### Ensuite, ancienne partie de Kiro : dossier `amazon-es-collecte/` (`fiches_agent<N>.csv`, collecteur `collecte_gaming_copilot.py`)
- **Agent 1 (650)** : portable-msi, portable-acer, portable-predator, portable-hp-victus, portable-hp-omen, portable-alienware, portable-razer, portable-asus, portable-lenovo (50 chacun), portable-autres 200
- **Agent 2 (642)** : ecrans-32 36, ecrans-4k 67, ecrans-2k 19, ecrans-oled-ultrawide 20, bras-simple 100, bras-double 100, pc-best-sellers 100, pc-rtx-50 100, pc-rx-9000 100
- **Agent 3 (600)** : console-ps5 60, console-ps4 30, console-ps3 15, console-xbox 45, casques-vr 50, manettes-best-sellers 100, manettes-ps5 100, manettes-xbox-series 100, manettes-palettes 100
- **Agent 4 (600)** : manettes-mobile, sticks-arcade, grips-manettes, strike-packs, stations-recharge, accessoires-console (100 chacun)

## Règles des sous-agents
- Brief complet à chacun : sa liste, les règles, ses fichiers.
- Pour chaque produit : titre, prix, marque, toutes les photos en grand, fiche technique complète, points clés. Rien d'inventé, aucun avis client. Même format CSV qu'avant (séparateur `;`), pages dans `html/<ASIN>.html`, photos dans `images/<ASIN>/`.
- Chacun n'écrit que dans ses propres fichiers, ouvre sa propre fenêtre de navigateur et relit les fichiers des autres avant chaque catégorie.
- Démarrage à une minute d'écart.
- CAPTCHA : pause de 15 min, jamais de contournement. Si deux agents sont bloqués en même temps, passe à 2 agents.
- Une catégorie sans assez de produits valables après toutes les sources est marquée « épuisée », avec la raison.
- Si tu ne peux pas créer de sous-agents, lance 4 collecteurs en parallèle dans 4 fenêtres et supervise-les.

## Ton rôle de superviseur
1. Vérifie régulièrement que les 4 avancent ; relance celui qui s'arrête, corrige les erreurs répétées. Un agent qui a fini sa liste de la phase 1 aide le plus en retard.
2. Contrôle des échantillons : prix, photos, fiche technique, bonne catégorie.
3. Tiens `docs/reprise/avancement.md` à jour (catégorie, collectés, restants, statut). Si tu es interrompu, tu reprends à partir de ce fichier.
4. À la fin de **chaque phase**, fusionne les fichiers des agents dans le `fiches.csv` de leur dossier, sans ASIN en double, et préviens-moi : la phase 1 peut être mise en boutique sans attendre la phase 2.

N'importe rien en base, ne déploie rien, ne commite rien : Claude Code s'en charge.
