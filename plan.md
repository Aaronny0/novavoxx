# Plan de collecte NOVAVOX — Amazon.es

## État et périmètre

**Recherches validées.** La campagne des classements généralistes Amazon.es est abandonnée ; sa source de 902 ASIN ne sera plus utilisée.

Le périmètre est celui des catégories NOVAVOX fournies par l’utilisateur : 121 catégories/sous-catégories codées, environ 10 produits par code, soit une cible indicative d’environ 1 210 fiches. Le volume final dépendra des produits réellement visibles sur Amazon.es qui satisfont les critères.

Les fiches historiques déjà présentes dans `amazon-es-collecte/fiches.csv`, leurs HTML dans `amazon-es-collecte/html/` et leurs images dans `amazon-es-collecte/images/` sont des données à conserver. Elles ne seront ni supprimées ni réécrites pour le changement de périmètre. Les nouveaux produits seront ajoutés au même CSV avec le code NOVAVOX exact dans `categorie`.

## Partage de la collecte

La source validée `amazon-es-collecte/novavox_targets.csv` contient 1 210 candidats indexés de 0 à 1 209, à raison de 10 par code dans l’ordre des recherches.

- Cette instance traite exclusivement les index **0 à 599** (`--start 0 --end 600`), de `laptops` jusqu’à `cooking` inclus.
- Les index **600 à 1 209**, de `vacuums` jusqu’à `camper`, sont attribués à un autre agent dans `amazon-es-collecte-antigravity/`. Cette instance ne collecte pas ces index et ne touche pas à ce dossier.
- La source `novavox_targets.csv` reste inchangée. Les lignes déjà présentes dans `fiches.csv` restent en place ; la collecte reprend en ajout uniquement, en ignorant les ASIN de cette part déjà `ok`.

## Critères de sélection

- Produits physiques, neufs ou reconditionnés, correspondant clairement au code NOVAVOX.
- Prix visible sur la fiche Amazon.es au moment de la collecte ; sinon produit exclu.
- Exclure les applications, livres numériques/e-books, cartes cadeaux, abonnements et autres produits numériques.
- Exclure les produits de marque Amazon Kindle, Echo, Fire TV, Ring et Blink.
- Ne pas déduire une catégorie, un prix ou une caractéristique absente.
- Respecter les pauses, la reprise, l’enregistrement immédiat, la règle de titre et la règle CAPTCHA du collecteur existant ; aucun contournement de CAPTCHA.
- Dédupliquer les nouveaux résultats sans altérer les fiches historiques.

## Recherches Amazon.es proposées — validation requise

Chaque recherche ci-dessous correspond à une page Amazon.es de la forme `https://www.amazon.es/s?k=<termes encodés>`. Les expressions sont en espagnol pour trouver les annonces locales. La recherche ne garantit pas qu’il existe dix produits admissibles ; la sélection se fera sur les fiches et les critères ci-dessus.

### Électronique — `electronics`

#### Informatique — `computing`

| Code | Recherche Amazon.es proposée |
|---|---|
| `laptops` | ordenadores portátiles |
| `monitors` | monitores para PC |
| `peripherals` | periféricos de ordenador teclado ratón |
| `desktops` | ordenadores de sobremesa |
| `tablets` | tablet Android iPad |
| `gaming-pc` | ordenador gaming sobremesa |
| `printers` | impresoras y escáneres |
| `components` | componentes para PC |
| `storage` | almacenamiento SSD discos duros |
| `networking` | routers y equipos de red |
| `refurbished-computing` | ordenador portátil reacondicionado |

#### Téléphonie — `phones`

| Code | Recherche Amazon.es proposée |
|---|---|
| `smartphones` | smartphones móviles libres |
| `phone-accessories` | accesorios para móvil fundas cargadores |
| `smartwatches` | relojes inteligentes smartwatch |
| `landline-phones` | teléfonos fijos inalámbricos |
| `refurbished-phones` | smartphone reacondicionado móvil |

#### Audio — `audio`

| Code | Recherche Amazon.es proposée |
|---|---|
| `home-cinema` | sistema home cinema receptor AV |
| `headphones` | auriculares cascos inalámbricos |
| `speakers` | altavoces Bluetooth altavoces hi-fi |
| `dj` | controlador DJ mesa de mezclas |

#### TV & vidéo — `tv-video`

| Code | Recherche Amazon.es proposée |
|---|---|
| `tvs` | televisores Smart TV |
| `projectors` | proyectores de vídeo |

#### Photo & caméra

| Code | Recherche Amazon.es proposée |
|---|---|
| `photo-video` | cámaras de fotos vídeo objetivos |

#### Instruments de musique

| Code | Recherche Amazon.es proposée |
|---|---|
| `music-instruments` | instrumentos musicales guitarra teclado |

### Mode — `fashion`

| Code | Recherche Amazon.es proposée |
|---|---|
| `outerwear` | abrigos y chaquetas |
| `knitwear` | jerséis y prendas de punto |
| `shoes` | zapatos y calzado |
| `women` | ropa de mujer |
| `men` | ropa de hombre |
| `kids` | ropa infantil niños |
| `jewelry` | joyería y relojes |
| `luggage` | maletas bolsos y equipaje |

### Maison — `home`

| Code | Recherche Amazon.es proposée |
|---|---|
| `decor` | decoración para el hogar |
| `kitchen` | menaje y utensilios de cocina |
| `lighting` | lámparas e iluminación interior |
| `rugs` | alfombras para el hogar |
| `home-linen` | ropa de hogar toallas cortinas |

#### Meubles — `furniture`

| Code | Recherche Amazon.es proposée |
|---|---|
| `sofas` | sofás para salón |
| `chairs` | sillas de comedor y oficina |
| `bedroom` | muebles de dormitorio armarios |
| `bathroom-furniture` | muebles de baño |
| `office-storage` | escritorios estanterías almacenamiento oficina |

#### Literie — `bedding`

| Code | Recherche Amazon.es proposée |
|---|---|
| `mattresses` | colchones |
| `bed-bases` | somieres bases para cama |
| `duvets-pillows` | edredones y almohadas |
| `bed-linen` | sábanas y ropa de cama |
| `beds` | camas para dormitorio |
| `mattress-toppers` | sobrecolchones topper |

### Beauté & soins — `beauty`

| Code | Recherche Amazon.es proposée |
|---|---|
| `beauty` | productos de belleza y cuidado personal |

### Sports & loisirs — `sports`

| Code | Recherche Amazon.es proposée |
|---|---|
| `cycling` | bicicletas y accesorios de ciclismo |
| `urban-mobility` | patinetes eléctricos movilidad urbana |
| `fitness` | mancuernas máquinas y material fitness |
| `sportswear` | ropa y calzado deportivo |
| `outdoor` | senderismo montaña camping |
| `team-sports` | material deportivo fútbol baloncesto |
| `racket-sports` | raquetas tenis pádel bádminton |
| `water-sports` | natación y deportes acuáticos |

### Électroménager — `appliances`

| Code | Recherche Amazon.es proposée |
|---|---|
| `laundry` | lavadoras y secadoras |
| `cooling` | frigoríficos y congeladores |
| `cooking` | hornos y placas de cocina |
| `vacuums` | aspiradoras y limpiadores |
| `breakfast` | cafeteras tostadoras desayuno |
| `small-kitchen-appliances` | freidoras de aire robots de cocina |
| `personal-care` | aparatos de cuidado personal belleza |
| `ironing-sewing` | planchas y máquinas de coser |
| `appliance-parts` | recambios y accesorios electrodomésticos |

### Jardin & animalerie — `garden`

| Code | Recherche Amazon.es proposée |
|---|---|
| `pools-spas` | piscinas y spas |
| `barbecue` | barbacoas y planchas de exterior |
| `garden-furniture` | muebles de jardín |
| `garden-power-tools` | herramientas eléctricas de jardín |
| `watering` | riego de jardín mangueras |
| `shade` | sombrillas y pérgolas |
| `gardening` | herramientas de jardinería |
| `pets` | productos para mascotas |
| `garden-sheds` | casetas y cobertizos de jardín |
| `garden-decor` | decoración de jardín |
| `outdoor-lighting` | iluminación exterior jardín |

### Bricolage — `diy`

| Code | Recherche Amazon.es proposée |
|---|---|
| `heating` | calefactores y calefacción para el hogar |
| `air-conditioning` | aire acondicionado y ventilación |
| `tools` | herramientas de bricolaje |
| `site-equipment` | material de obra y construcción |
| `workshop` | bancos de trabajo y equipamiento de taller |
| `joinery` | carpintería puertas ventanas |
| `smart-home` | domótica hogar inteligente |
| `bathroom-plumbing` | grifería y fontanería de baño |
| `kitchen-plumbing` | grifería y fontanería de cocina |
| `electrical` | material eléctrico enchufes interruptores |
| `paint-flooring` | pintura y revestimientos de suelo |

### Jeux vidéo & consoles — `video-games`

| Code | Recherche Amazon.es proposée |
|---|---|
| `nintendo` | Nintendo Switch consola juegos accesorios |
| `playstation` | PlayStation 5 consola juegos accesorios |
| `xbox` | Xbox Series X Series S consola juegos |
| `merchandise` | merchandising videojuegos |
| `refurbished-games` | consolas y videojuegos reacondicionados |

### Jouets — `toys`

| Code | Recherche Amazon.es proposée |
|---|---|
| `outdoor-toys` | juguetes de exterior columpios |
| `construction-toys` | juguetes de construcción bloques |
| `board-games` | juegos de mesa y juegos educativos |
| `dolls-plush` | muñecas y peluches |
| `pretend-play` | disfraces cocinitas juegos de imitación |
| `creative-play` | manualidades infantiles plastilina |
| `bar-games` | juegos de mesa para bares futbolín dardos |
| `baby-toys` | juguetes para bebé estimulación |

### Puériculture — `baby`

| Code | Recherche Amazon.es proposée |
|---|---|
| `strollers` | cochecitos y sillas de paseo para bebé |
| `car-seats` | sillas de coche para bebé |
| `nursery` | muebles para habitación de bebé |
| `baby-feeding` | tronas biberones alimentación bebé |
| `baby-safety` | seguridad barreras protección bebé |
| `baby-bath` | bañeras y productos de higiene bebé |
| `baby-travel` | portabebés y accesorios de viaje bebé |
| `diapers` | pañales para bebé |
| `maternity` | ropa premamá y lactancia |
| `baby-clothes` | ropa para bebé |

### Auto & moto — `auto`

| Code | Recherche Amazon.es proposée |
|---|---|
| `car-parts` | piezas y repuestos para coche |
| `tyres` | neumáticos para coche |
| `vehicles` | vehículos y accesorios de automoción |
| `car-care` | limpieza y cuidado del coche |
| `roof-racks` | barras de techo y portaequipajes para coche |
| `car-tools` | herramientas para automóvil mecánica |
| `car-equipment` | equipamiento y accesorios para coche |
| `moto-equipment` | equipamiento motorista casco chaqueta moto |
| `car-electronics` | electrónica para coche cámara dashcam GPS |
| `camper` | accesorios para autocaravana y caravana |

## Lots et rythme proposés

- Environ 10 fiches admissibles par code, regroupées par code NOVAVOX.
- Un produit à la fois, sans dépasser deux onglets ; une ligne CSV immédiatement après chaque produit.
- Mêmes pauses aléatoires de 1,5 à 3,5 secondes, pause longue tous les 20 produits et règle CAPTCHA (pause 60 secondes ; arrêt du lot après trois CAPTCHA consécutifs) que le collecteur existant.
- Estimation de planification : à confirmer après validation de la sélection des recherches ; le nombre de produits admissibles varie selon le code.
- Reprise sans retraiter les ASIN déjà collectés avec succès, tout en préservant les anciennes lignes.

## Validation avant exécution

La liste de recherches, la cible indicative (~10 par code) et les critères de sélection sont soumis à validation. N’ouvrir aucune série de fiches produit et ne lancer aucun lot de la nouvelle mission avant confirmation explicite.
