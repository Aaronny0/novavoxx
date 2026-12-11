// Range le catalogue LOCAL : corrige les produits mal placés, puis découpe les gros rayons en sous-rayons.
//   node --env-file=.env scripts/organize-categories.mjs --dry-run            (compte, n'écrit rien)
//   node --env-file=.env scripts/organize-categories.mjs --dry-run --show mice-wired   (exemples d'un rayon)
//   node --env-file=.env scripts/organize-categories.mjs                      (applique)
//
// Le classement se fait sur le nom du produit (français, espagnol ou anglais selon la source).
// Idempotent. Un produit qu'aucune règle ne reconnaît reste dans son rayon parent.
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const DRY = process.argv.includes('--dry-run');
const SHOW = process.argv.includes('--show') ? process.argv[process.argv.indexOf('--show') + 1] : null;
const MIN_PRODUCTS = 4; // un sous-rayon quasi vide n'est pas créé

const norm = (s) => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slugify = (s) => norm(s.replace(/&/g, ' et ')).replace(/ /g, '-');
const re = (...parts) => new RegExp(`\\b(?:${parts.join('|')})`);

// Mots réutilisés (fr | es | en)
const KEYBOARD = 'clavier|teclado|keyboard';
const MOUSE = 'souris(?! (?:d|pour) )|raton(?!era)|mouse(?! ?pad)|gaming mice';
const WIRELESS = 'sans fil|inalambric|wireless|bluetooth|2 4 ?ghz|2 4g';
const RENEWED = 'reconditionn|reacondicionad|renewed|refurbished';
const CASE = 'case|cover|coque|etui|housse|funda|carcasa|sleeve';

// ── 1. Produits mal placés : [rayon d'origine, rayon de destination, motif, exclusion] ──────────
const MOVES = [
  // « Périphériques » servait de fourre-tout.
  ['peripherals', 'mousepads', re('mouse ?pad', 'tapis de souris', 'alfombrilla', 'glasspad', 'desk ?mat', 'slimflex')],
  ['peripherals', 'keyboard-accessories', re('keycaps?', 'repose poignets?', 'reposamunecas', 'switch (?:magnetique|pack|kit)', 'pack de switch')],
  ['peripherals', 'mouse-accessories', re('patins?', 'skates', 'grip tape', 'ghostglides', 'strikeskates')],
  ['peripherals', 'tablets', re(`(?:${CASE})\\b.*\\b(?:tablet|ipad|fire hd|h d ?(?:8|10))`, `(?:tablet|ipad)\\b.*\\b(?:${CASE})`)],
  ['peripherals', 'phone-accessories', re('iphone', 'galaxy s\\d', 'chargeur (?:secteur|allume)', 'power ?bank')],
  ['peripherals', 'keyboards', re(KEYBOARD), re(CASE, 'cover', 'stickers?', 'protector', 'funda', 'keycaps?')],
  ['peripherals', 'mice', re(MOUSE), re('stickers?', CASE, 'tapis', 'pad')],
  ['peripherals', 'headphones', re('casque', 'auriculares', 'headset', 'headphones?', 'earbuds'), re('stand', 'support')],
  ['peripherals', 'controllers', re('manette', 'gamepad', 'mando (?:inalambrico|para|gaming)')],
  ['peripherals', 'streaming', re('webcam', 'microphone', 'microfono', 'micro (?:usb|cravate|gaming)')],
  ['peripherals', 'storage', re('cle usb', 'pendrive', 'disque dur', 'disco duro', 'ssd', 'flash drive', 'carte (?:micro ?)?sd')],
  ['peripherals', 'monitors', re('monitor (?:gaming|portatil|de \\d)', 'portable monitor')],
  // Quelques égarés ailleurs.
  ['keyboards', 'keyboard-accessories', re('keycaps?', 'repose poignets?'), re('clavier (?:gaming|mecanique|sans fil)')],
  ['mice', 'mousepads', re('tapis de souris', 'alfombrilla', 'mouse ?pad')],
  ['gaming-pc', 'headset-accessories', re('support casque', 'soporte (?:para )?auriculares')],
  ['gaming-pc', 'desktops', re('pc ?s? ?gaming', 'nitropc', 'stgsivir', 'ordenador', 'sobremesa')],
  ['gaming-pc', 'mousepads', re('pad rubidium', 'the g lab pad')],
  ['monitors', 'monitor-arms', re('support (?:d )?ecran', 'support moniteur', 'soporte (?:para |de )?(?:\\d )?monitor', 'monitor (?:arm|mount|stand)', 'bras (?:pour )?ecran'), re('altavoces', 'hdmi \\d')],
  ['smartphones', 'phone-accessories', re(`(?:${CASE}) (?:pour|para|for|compatible)`, 'protector de pantalla', 'screen protector', 'chargeur')],
];

// Produits Maxesport : le titre (« Pulsar X2 », « Lamzu Maya ») ne dit pas toujours ce qu'est l'article.
// On lit d'abord les gammes connues, puis le premier type cité dans la description.
const MXS_TITLES = [
  ['mouse-accessories', re('aero mod', 'base mod', 'stickers', 'supergrip', 'ultraglide', 'ergo base', 'dongle')],
  ['keyboard-accessories', re('palm rest', 'repose poignet', 'mod kit')],
  ['streaming', re('micarm', 'xstrm')],
  ['headphones', re('atk horizon', 'neptune n9', 'logitech pro x$')],
  ['keyboards', re('atk68', 'xpad mini', 'darmoshark (?:k2|sk16)')],
  ['mousepads', re('pro series (?:saturn|prx|d4v41)', 'es pd170')],
];
const MXS_TYPES = [
  ['mousepads', /\btapis(?! de sol)/],
  ['keyboards', /\b(?:clavier|keypad|macro ?pad)/],
  ['headphones', /\b(?:casque|iem)\b/],
  ['streaming', /\bmicrophone\b/],
  ['mice', /\bsouris\b/],
  ['mousepads', /\bglisse\b/],
  ['merchandise', /\bgout\b/],
];
// Erreurs sans ambiguïté, quel que soit le rayon d'origine.
function mxsStray(p) {
  if (/\b(?:boisson|incroyable gout)\b/.test(p.d)) return 'merchandise';
  if (p.code !== 'mousepads') return null;
  if (/\bdots\b/.test(p.n) && /\bpatins\b/.test(p.d)) return 'mouse-accessories';
  if (/\b(?:ansi|iso)\b/.test(p.n) && /\bclavier\b/.test(p.d)) return 'keyboards';
  if (/\bchaises? gaming\b/.test(p.d)) return 'gaming-chairs';
  return null;
}
function mxsType(p) {
  const known = MXS_TITLES.find(([, rule]) => rule.test(p.n));
  if (known) return known[0];
  const found = MXS_TYPES.map(([code, rule]) => [code, p.d.search(rule)]).filter(([, i]) => i >= 0).sort((a, b) => a[1] - b[1]);
  return found[0]?.[0] ?? null;
}

// ── 2. Sous-rayons : parent → [code, nom fr, nom es, motif]. Premier motif gagnant ; motif null = tout le reste. ──
const GAMING_MOUSE = re('gaming', 'gamer', 'juegos', 'dpi', 'rgb', '8k', '4k', 'viper', 'deathadder', 'superlight', 'rival', 'basilisk');
const SPLITS = {
  keyboards: [
    ['keyboards-combo', 'Packs clavier + souris', 'Packs teclado y ratón', re('combo', `(?:${KEYBOARD}) (?:and|y|et) (?:mouse|raton|souris)`, '(?:pack|set|ensemble|kit) (?:de )?(?:clavier|teclado)', `(?:${KEYBOARD})\\b.{0,60}\\b(?:avec|con) (?:souris|raton)`)],
    ['keyboards-magnetic', 'Claviers magnétiques', 'Teclados magnéticos', re('magneti', 'hall effect', 'he\\b', 'tmr\\b', 'rapid trigger', '\\d\\dhe\\b')],
    ['keyboards-mechanical', 'Claviers mécaniques', 'Teclados mecánicos', re('mecani', 'mechanical', 'switch', 'interruptor', 'ansi', 'iso (?:fr|us|es|uk|de)', 'qmk', 'hot ?swap')],
    ['keyboards-wireless', 'Claviers sans fil', 'Teclados inalámbricos', re(WIRELESS)],
    ['keyboards-wired', 'Claviers filaires', 'Teclados con cable', null],
  ],
  mice: [
    ['mice-ergonomic', 'Souris verticales & trackballs', 'Ratones verticales y trackball', re('vertical', 'trackball')],
    ['mice-gaming-wireless', 'Souris gaming sans fil', 'Ratones gaming inalámbricos', (n, p) => (p.src === 'MXS' || GAMING_MOUSE.test(n)) && re(WIRELESS).test(n)],
    ['mice-gaming-wired', 'Souris gaming filaires', 'Ratones gaming con cable', (n, p) => p.src === 'MXS' || GAMING_MOUSE.test(n)],
    ['mice-office-wireless', 'Souris bureautiques sans fil', 'Ratones de oficina inalámbricos', re(WIRELESS)],
    ['mice-office', 'Souris bureautiques', 'Ratones de oficina', null],
  ],
  'mouse-accessories': [
    ['mouse-skates', 'Patins de souris', 'Patines para ratón', re('patins?', 'skates?', 'teflon', 'ptfe', 'glides?', 'dots')],
    ['mouse-grips', 'Grips', 'Grips', re('grips?', 'truegrip', 'ghostgrips')],
    ['mouse-sleeves', 'Manchettes & gants', 'Manguitos y guantes', re('manchettes?', 'sleeves?', 'gants?', 'glove')],
    ['mouse-dongles', 'Dongles, câbles & bungees', 'Receptores, cables y bungees', re('dongle', 'cable', 'bungee', 'receiver', 'recepteur')],
  ],
  mousepads: [
    ['mousepads-glass', 'Tapis en verre', 'Alfombrillas de cristal', re('verre', 'glass', 'cristal', 'cerapad', 'ceramic', 'skypad')],
    ['mousepads-rgb', 'Tapis RGB', 'Alfombrillas RGB', re('rgb', 'led')],
    ['mousepads-xxl', 'Grands tapis XXL', 'Alfombrillas XXL', re('xxl', '[34]xl', 'desk ?mat', '(?:80|90|100|120)0 ?x', '(?:80|90) ?x ?(?:30|40)')],
    ['mousepads-standard', 'Tapis souples', 'Alfombrillas de tela', null],
  ],
  'keyboard-accessories': [
    ['keycaps', 'Keycaps', 'Keycaps', re('keycaps?', 'capuchons', 'teclas')],
    ['keyboard-switches', 'Switchs', 'Interruptores', re('switch', 'interruptor')],
    ['wrist-rests', 'Repose-poignets', 'Reposamuñecas', re('repose ?poignets?', 'wrist ?rest', 'reposamunecas', 'carpio', 'palm rest')],
    ['keyboard-cables', 'Câbles', 'Cables', re('cable', 'coiled')],
  ],
  controllers: [
    ['controllers-playstation', 'Manettes PlayStation', 'Mandos PlayStation', re('ps[345]', 'dualsense', 'dualshock', 'playstation')],
    ['controllers-xbox', 'Manettes Xbox', 'Mandos Xbox', re('xbox')],
    ['controllers-switch', 'Manettes Switch', 'Mandos Switch', re('switch', 'nintendo', 'joy ?con')],
    ['controllers-pc', 'Manettes PC & mobile', 'Mandos PC y móvil', null],
  ],
  'console-accessories': [
    ['console-paddles', 'Palettes & modules', 'Paletas y módulos', re('palettes?', 'paletas?', 'strike pack', 'cronus', 'thumb ?sticks?', 'kontrolfreek')],
    ['console-charging', 'Chargeurs & batteries', 'Cargadores y baterías', re('charg', 'cargador', 'bateria', 'batterie', 'battery', 'dock')],
    ['console-cases', 'Housses & protections', 'Fundas y protectores', re(CASE, 'protecti', 'protector', 'skin', 'faceplate')],
    ['console-stands', 'Supports & rangement', 'Soportes y almacenamiento', re('support', 'soporte', 'stand', 'holder', 'mount', 'station')],
  ],
  streaming: [
    ['streaming-webcams', 'Webcams', 'Webcams', re('webcam', 'web cam', 'camera web', 'camara web', 'cam (?:pro|plus)')],
    ['streaming-mics', 'Microphones', 'Micrófonos', re('micro', 'mic\\b', 'seiren', 'fifine')],
    ['streaming-lights', 'Éclairage', 'Iluminación', re('light', 'lumiere', 'eclairage', 'anneau', 'aro de luz', 'luz', 'lamp')],
    ['streaming-control', 'Capture & contrôle', 'Captura y control', re('capture', 'captura', 'capturadora', 'stream ?deck', 'mix', 'cam link')],
  ],
  headphones: [
    ['headphones-accessories', 'Étuis & accessoires', 'Fundas y accesorios', re(`(?:${CASE}) (?:for|pour|para|compatible)`, 'silicone case', 'ear ?tips', 'coussinets', 'almohadillas', 'transmetteur')],
    ['headphones-gaming', 'Casques gaming', 'Auriculares gaming', re('gaming', 'gamer', 'ps[45]', 'xbox', 'arctis', 'blackshark', 'kraken', 'horus ?x')],
    ['headphones-earbuds', 'Écouteurs sans fil', 'Auriculares inalámbricos', re('earbuds?', 'true wireless', 'tws', 'airpods', 'buds', 'ecouteurs (?:sans fil|bluetooth|true)', 'auriculares in ?ear')],
    ['headphones-iem', 'Intra-auriculaires filaires', 'Auriculares con cable', re('iem', 'intra', 'in ear', 'ecouteurs', 'moondrop')],
    ['headphones-over-ear', 'Casques audio', 'Cascos de audio', null],
  ],
  monitors: [
    ['monitors-portable', 'Écrans portables', 'Monitores portátiles', re('portable', 'portatil')],
    ['monitors-gaming', 'Écrans gaming', 'Monitores gaming', re('gaming', 'gamer', 'g master', '(?:1[2-9]\\d|[2-6]\\d\\d) ?hz')],
    ['monitors-office', 'Écrans bureautiques', 'Monitores de oficina', null],
  ],
  laptops: [
    ['laptops-refurbished', 'Portables reconditionnés', 'Portátiles reacondicionados', re(RENEWED)],
    ['laptops-gaming', 'PC portables gamer', 'Portátiles gaming', re('gaming', 'gamer', 'rtx', 'gtx')],
    ['laptops-apple', 'MacBook', 'MacBook', re('macbook')],
    ['laptops-chromebook', 'Chromebooks', 'Chromebooks', re('chromebook')],
    ['laptops-office', 'PC portables bureautiques', 'Portátiles de oficina', null],
  ],
  desktops: [
    ['desktops-refurbished', 'PC reconditionnés', 'PC reacondicionados', re(RENEWED)],
    ['desktops-gaming', 'PC gamer', 'PC gaming', re('gaming', 'gamer', 'rtx', 'gtx', 'rx ?\\d{3}')],
    ['desktops-aio', 'Tout-en-un', 'Todo en uno', re('all in one', 'aio', 'tout en un', 'todo en uno', 'imac')],
    ['desktops-mini', 'Mini PC', 'Mini PC', re('mini', 'micro', 'tiny', 'nuc')],
    ['desktops-office', 'PC de bureau classiques', 'PC de sobremesa', null],
  ],
  components: [
    ['components-gpu', 'Cartes graphiques', 'Tarjetas gráficas', re('graphics card', 'carte graphique', 'tarjeta grafica', 'geforce', 'radeon rx')],
    ['components-motherboard', 'Cartes mères', 'Placas base', re('motherboard', 'carte mere', 'placa base', 'mainboard')],
    ['components-case-psu', 'Boîtiers & alimentations', 'Cajas y fuentes', re('boitier', 'power supply', 'alimentation', 'fuente de alimentacion', 'pc case', 'tower')],
    ['components-cooling', 'Refroidissement', 'Refrigeración', re('cooler', 'cooling', 'ventilateur', 'ventilador', 'watercooling', 'ventirad', 'fan', 'thermal')],
    ['components-cpu', 'Processeurs', 'Procesadores', re('processor', 'processeur', 'procesador', 'ryzen [3579]', 'core i[3579]')],
    ['components-ram', 'Mémoire RAM', 'Memoria RAM', re('ddr[345]', 'ram\\b', 'sodimm')],
    ['components-boards', 'Cartes de développement', 'Placas de desarrollo', re('raspberry', 'arduino', 'orange pi', 'esp32')],
  ],
  storage: [
    ['storage-cards', 'Cartes mémoire', 'Tarjetas de memoria', re('micro ?sd', 'sdxc', 'sdhc', 'carte (?:memoire|sd)', 'tarjeta (?:de memoria|sd|micro)', 'memory card')],
    ['storage-ssd', 'SSD', 'SSD', re('ssd', 'nvme')],
    ['storage-usb', 'Clés USB', 'Memorias USB', re('cle usb', 'pendrive', 'pen drive', 'flash drive', 'memoria usb', 'thumb drive')],
    ['storage-hdd', 'Disques durs', 'Discos duros', re('disque dur', 'disco duro', 'hard drive', 'hdd')],
    ['storage-enclosures', 'Boîtiers & serveurs NAS', 'Carcasas y NAS', re('nas\\b', 'enclosure', 'boitier', 'carcasa', 'dock')],
  ],
  printers: [
    ['printers-ink', 'Cartouches & toners', 'Cartuchos y tóner', re('cartouche', 'cartucho', 'toner', 'ink', 'encre', 'tinta', 'ruban')],
    ['printers-scanners', 'Scanners', 'Escáneres', re('scanner', 'escaner')],
    ['printers-machines', 'Imprimantes', 'Impresoras', re('imprimante', 'impresora', 'printer', 'multifonction', 'multifuncion')],
    ['printers-paper', 'Papier & consommables', 'Papel y consumibles', re('papier', 'papel', 'paper', 'etiquet', 'label(?! ?(?:printer|maker))', 'filament')],
  ],
  networking: [
    ['network-wifi', 'Routeurs & Wi-Fi', 'Routers y Wi-Fi', re('router', 'routeur', 'wi ?fi', 'mesh', 'repeteur', 'repetidor', 'extender')],
    ['network-switches', 'Switchs & CPL', 'Switches y PLC', re('switch', 'cpl', 'powerline', 'plc')],
    ['network-cables', 'Câbles réseau', 'Cables de red', re('cable', 'ethernet', 'rj45', 'cat ?[5678]')],
  ],
  tablets: [
    ['tablets-accessories', 'Coques & accessoires tablettes', 'Fundas y accesorios de tablet', re(CASE, 'protector', 'stylus', 'stylet', 'lapiz', 'pencil', 'support', 'soporte', 'stand', 'clavier', 'teclado')],
    ['tablets-devices', 'Tablettes tactiles', 'Tabletas', null],
  ],
  smartphones: [
    ['smartphones-apple', 'iPhone', 'iPhone', re('iphone', 'apple')],
    ['smartphones-samsung', 'Samsung Galaxy', 'Samsung Galaxy', re('samsung', 'galaxy')],
    ['smartphones-xiaomi', 'Xiaomi, Redmi & Poco', 'Xiaomi, Redmi y Poco', re('xiaomi', 'redmi', 'poco')],
    ['smartphones-basic', 'Mobiles à touches & seniors', 'Móviles básicos y para mayores', re('doro', 'telephone mobile', 'senior', 'mayores', 'nokia 1', 'gigaset gl')],
    ['smartphones-other', 'Autres marques', 'Otras marcas', null],
  ],
  'phone-accessories': [
    ['phone-screen', 'Protections d’écran', 'Protectores de pantalla', re('screen protector', 'protector de pantalla', 'tempered glass', 'verre trempe', 'cristal templado', 'protege ecran', 'film', 'plastron')],
    ['phone-straps', 'Bracelets de montre', 'Correas de reloj', re('bands?\\b', 'bracelet', 'correa', 'apple watch', 'watch strap')],
    ['phone-chargers', 'Chargeurs & câbles', 'Cargadores y cables', re('chargeur', 'charger', 'cargador', 'cable', 'power ?bank', 'batterie', 'bateria')],
    ['phone-cases', 'Coques & étuis', 'Fundas y carcasas', re(CASE)],
    ['phone-mounts', 'Supports', 'Soportes', re('support', 'soporte', 'holder', 'mount', 'tripod', 'trepied')],
  ],
  tvs: [
    ['tv-antennas', 'Antennes & réception', 'Antenas y recepción', re('antenne', 'antena', 'coupleur', 'amplificateur', 'parabole', 'decodeur', 'tnt', 'repartiteur', 'lnb', 'pylone', 'mat\\b')],
    ['tv-remotes', 'Télécommandes', 'Mandos a distancia', re('telecommande', 'mando a distancia', 'remote')],
    ['tv-mounts', 'Supports & meubles TV', 'Soportes y muebles de TV', re('support', 'soporte', 'meuble', 'mueble', 'pied', 'fixation', 'accessoire')],
    ['tv-oled', 'Téléviseurs OLED', 'Televisores OLED', re('(?:tv|tele|televiseur|televisor)\\b.*oled', 'oled')],
    ['tv-qled', 'Téléviseurs QLED & Mini LED', 'Televisores QLED y Mini LED', re('qled', 'mini ?led', 'qned', 'neo qled')],
    ['tv-led', 'Téléviseurs LED', 'Televisores LED', re('(?:tv|tele|televiseur|televisor|smart tv)\\b', 'led')],
  ],
  'photo-video': [
    ['photo-drones', 'Drones & accessoires', 'Drones y accesorios', re('drone', 'dji', 'helices')],
    ['photo-bags', 'Sacs & trépieds', 'Bolsas y trípodes', re('sac\\b', 'sac a', 'etui', 'housse', 'trepied', 'tripode', 'monopode', 'bolsa', 'mochila', 'fourre tout')],
    ['photo-filters', 'Objectifs & filtres', 'Objetivos y filtros', re('filtre', 'filtro', 'objectif', 'objetivo', 'bague', 'pare soleil', 'lens')],
    ['photo-binoculars', 'Jumelles & optique', 'Prismáticos y óptica', re('jumelles', 'prismaticos', 'longue vue', 'telescope', 'monoculaire', 'microscope')],
    ['photo-power', 'Batteries, flashs & cartes', 'Baterías, flashes y tarjetas', re('batterie', 'bateria', 'chargeur', 'cargador', 'flash', 'torche', 'carte memoire')],
    ['photo-cameras', 'Appareils photo & caméras', 'Cámaras de fotos y vídeo', re('appareil photo', 'camara', 'camera', 'camescope', 'reflex', 'hybride', 'gopro')],
  ],
  laundry: [
    ['laundry-dishwashers', 'Lave-vaisselle', 'Lavavajillas', re('lave vaisselle', 'lavavajillas')],
    ['laundry-washer-dryers', 'Lave-linge séchants', 'Lavasecadoras', re('lave linge sechant', 'lavante sechante', 'lavasecadora')],
    ['laundry-dryers', 'Sèche-linge', 'Secadoras', re('seche linge', 'secadora')],
    ['laundry-washers', 'Lave-linge', 'Lavadoras', re('lave linge', 'lavadora')],
  ],
  cooling: [
    ['cooling-wine', 'Caves à vin', 'Vinotecas', re('cave a vin', 'cave de', 'vinoteca')],
    ['cooling-freezers', 'Congélateurs', 'Congeladores', re('congelateur', 'congelador', 'arcon')],
    ['cooling-fridges', 'Réfrigérateurs', 'Frigoríficos', re('refrigerateur', 'frigorifico', 'frigo', 'nevera', 'combi')],
  ],
  cooking: [
    ['cooking-hoods', 'Hottes', 'Campanas', re('hotte', 'campana', 'groupe filtrant')],
    ['cooking-microwaves', 'Micro-ondes', 'Microondas', re('micro ondes', 'microondas')],
    ['cooking-hobs', 'Plaques de cuisson', 'Placas de cocina', re('plaque', 'placa', 'table de cuisson', 'domino', 'encimera')],
    ['cooking-ranges', 'Cuisinières & pianos', 'Cocinas', re('cuisiniere', 'piano de cuisson', 'cocina (?:de )?(?:gas|butano|induccion)')],
    ['cooking-ovens', 'Fours', 'Hornos', re('four\\b', 'horno')],
  ],
  vacuums: [
    ['vacuums-robots', 'Aspirateurs robots', 'Robots aspiradores', re('robot')],
    ['vacuums-bags', 'Sacs, filtres & accessoires', 'Bolsas, filtros y accesorios', re('sacs? ', 'filtres?', 'filtros?', 'brosse', 'cepillo', 'accessoire', 'recambio')],
    ['vacuums-cordless', 'Aspirateurs balais', 'Aspiradoras escoba', re('balai', 'escoba', 'sans fil', 'sin cable', 'inalambric', 'a main', 'de mano')],
    ['vacuums-cleaners', 'Nettoyeurs vapeur & haute pression', 'Limpiadores', re('nettoyeur', 'vapeur', 'vapor', 'haute pression', 'hidrolimpiadora', 'shampouineu')],
    ['vacuums-canister', 'Aspirateurs traîneaux', 'Aspiradoras de trineo', re('aspirateur', 'aspirador')],
  ],
  breakfast: [
    ['breakfast-coffee', 'Machines à café', 'Cafeteras', re('cafe', 'cafetiere', 'cafetera', 'expresso', 'espresso', 'nespresso', 'dolce gusto', 'senseo', 'moulin')],
    ['breakfast-kettles', 'Bouilloires & théières', 'Hervidores y teteras', re('bouilloire', 'hervidor', 'theiere', 'tetera')],
    ['breakfast-toasters', 'Grille-pain', 'Tostadoras', re('grille pain', 'tostadora', 'toaster')],
    ['breakfast-juicers', 'Presse-agrumes & centrifugeuses', 'Exprimidores y licuadoras', re('presse agrume', 'exprimidor', 'centrifugeuse', 'licuadora', 'extracteur')],
  ],
  'small-kitchen-appliances': [
    ['kitchen-fryers', 'Friteuses', 'Freidoras', re('friteuse', 'freidora', 'air ?fryer')],
    ['kitchen-blenders', 'Blenders & mixeurs', 'Batidoras', re('blender', 'mixeur', 'mixer', 'batidora', 'hachoir', 'picadora')],
    ['kitchen-robots', 'Robots de cuisine', 'Robots de cocina', re('robot', 'petrin', 'amasadora', 'multicuiseur')],
    ['kitchen-grills', 'Grills, planchas & raclettes', 'Planchas y grills', re('grill', 'plancha', 'raclette', 'gaufrier', 'gofrera', 'crepiere', 'sandwich', 'fondue')],
    ['kitchen-cookers', 'Cuiseurs', 'Ollas y vaporeras', re('cuiseur', 'olla', 'vaporera', 'autocuiseur', 'yaourtiere', 'arrocera')],
  ],
  merchandise: [
    ['merch-jerseys', 'Maillots', 'Camisetas oficiales', re('maillot', 'jersey')],
    ['merch-clothing', 'T-shirts, sweats & vestes', 'Sudaderas y ropa', re('t shirt', 'tee shirt', 'hoodie', 'sweat', 'veste', 'jacket', 'jogging', 'polo', 'short', 'crewneck', 'pantalon', 'top\\b')],
    ['merch-drinks', 'Boissons & shakers', 'Bebidas y shakers', re('g fuel', 'levlup', 'x zero', 'kumite', '1337 pharma', 'shaker', 'hydratation', 'energy', 'gourde', 'bouteille', 'tumbler')],
    ['merch-goodies', 'Figurines & goodies', 'Figuras y regalos', null],
  ],
  'gaming-chairs': [
    ['chairs-noblechairs', 'Noblechairs', 'Noblechairs', re('noblechairs')],
    ['chairs-arozzi', 'Arozzi', 'Arozzi', re('arozzi')],
    ['chairs-rekt', 'REKT', 'REKT', re('rekt')],
    ['chairs-dxracer', 'DXRacer', 'DXRacer', re('dxracer')],
    ['chairs-other', 'Autres sièges', 'Otras sillas', null],
  ],
  shoes: [
    ['shoes-boots', 'Bottes & bottines', 'Botas y botines', re('boots?', 'bottes?', 'bottines?', 'botas?', 'botines')],
    ['shoes-sandals', 'Sandales & chaussons', 'Sandalias y zapatillas de casa', re('sandal', 'slippers?', 'chaussons?', 'tongs?', 'flip flops?', 'chanclas', 'slides?\\b', 'clogs?')],
    ['shoes-sneakers', 'Baskets & sport', 'Zapatillas deportivas', re('sneakers?', 'running', 'baskets?', 'athletic', 'tennis', 'walking shoes?', 'trainers?', 'zapatillas')],
    ['shoes-dress', 'Chaussures de ville', 'Zapatos de vestir', re('heels?', 'pumps?', 'oxford', 'loafers?', 'flats?', 'dress shoes?', 'mocassin')],
  ],
  jewelry: [
    ['jewelry-watches', 'Montres', 'Relojes', re('watch(?:es)?\\b', 'montres?', 'reloj')],
    ['jewelry-rings', 'Bagues', 'Anillos', re('rings?\\b', 'bagues?', 'anillos?')],
    ['jewelry-necklaces', 'Colliers & pendentifs', 'Collares y colgantes', re('necklace', 'pendant', 'collier', 'collar', 'chain')],
    ['jewelry-earrings', 'Boucles d’oreilles', 'Pendientes', re('earrings?', 'boucles? d oreilles?', 'pendientes', 'studs?\\b', 'hoops?\\b')],
    ['jewelry-bracelets', 'Bracelets', 'Pulseras', re('bracelets?', 'bangle', 'pulsera')],
  ],
  luggage: [
    ['luggage-suitcases', 'Valises', 'Maletas', re('suitcase', 'luggage set', 'carry on', 'spinner', 'valise', 'maleta')],
    ['luggage-backpacks', 'Sacs à dos', 'Mochilas', re('backpack', 'sac a dos', 'mochila')],
    ['luggage-wallets', 'Portefeuilles', 'Carteras', re('wallet', 'portefeuille', 'cartera', 'card holder', 'billetera')],
    ['luggage-handbags', 'Sacs à main & bandoulière', 'Bolsos', re('handbag', 'purse', 'tote', 'crossbody', 'shoulder bag', 'sac a main', 'bolso', 'clutch', 'satchel')],
    ['luggage-travel', 'Sacs de voyage & trousses', 'Bolsas de viaje', re('duffe?l', 'travel bag', 'toiletry', 'packing', 'lunch bag', 'bag\\b')],
  ],
  beauty: [
    ['beauty-hair', 'Cheveux', 'Cabello', re('hair', 'shampoo', 'cheveux', 'cabello', 'champu', 'conditioner', 'wig')],
    ['beauty-makeup', 'Maquillage', 'Maquillaje', re('makeup', 'make up', 'lipstick', 'mascara', 'eyeshadow', 'foundation', 'maquillaje', 'maquillage', 'lip gloss', 'eyeliner', 'concealer')],
    ['beauty-nails', 'Ongles', 'Uñas', re('nails?\\b', 'ongles', 'unas', 'manicure', 'polish')],
    ['beauty-fragrance', 'Parfums', 'Perfumes', re('perfume', 'parfum', 'cologne', 'eau de', 'fragrance')],
    ['beauty-skin', 'Soins visage & corps', 'Cuidado facial y corporal', re('serum', 'cream', 'creme', 'crema', 'lotion', 'moisturizer', 'face', 'facial', 'skin', 'soap', 'body', 'visage', 'sunscreen', 'mask')],
  ],
  decor: [
    ['decor-wall', 'Tableaux & décoration murale', 'Decoración de pared', re('wall', 'poster', 'canvas', 'painting', 'cuadro', 'pared', 'mural', 'tableau', 'tapestry', 'sticker', 'decal', 'sign\\b')],
    ['decor-candles', 'Bougies & senteurs', 'Velas y aromas', re('candle', 'vela', 'bougie', 'diffuser', 'incense')],
    ['decor-mirrors', 'Miroirs & horloges', 'Espejos y relojes', re('mirror', 'miroir', 'espejo', 'clock', 'horloge', 'reloj')],
    ['decor-vases', 'Vases, plantes & objets', 'Jarrones, plantas y figuras', re('vase', 'jarron', 'plant', 'planta', 'flower', 'figurine', 'statue', 'sculpture', 'ornament')],
    ['decor-christmas', 'Fêtes & Noël', 'Fiestas y Navidad', re('christmas', 'navidad', 'noel', 'halloween', 'party', 'wreath', 'garland')],
  ],
  kitchen: [
    ['kitchen-cookware', 'Casseroles & poêles', 'Ollas y sartenes', re('pan\\b', 'pans', 'pot\\b', 'pots', 'skillet', 'sarten', 'olla', 'casserole', 'poele', 'cookware', 'wok')],
    ['kitchen-knives', 'Couteaux & découpe', 'Cuchillos y corte', re('knife', 'knives', 'cuchillo', 'couteau', 'cutting board', 'tabla de cortar', 'peeler', 'grater')],
    ['kitchen-tableware', 'Vaisselle & verres', 'Vajilla y vasos', re('plate', 'bowl', 'mug', 'cup', 'glass', 'vaso', 'taza', 'plato', 'assiette', 'verre', 'cutlery', 'spoon', 'fork')],
    ['kitchen-storage', 'Rangement & conservation', 'Almacenaje', re('storage', 'container', 'jar', 'organizer', 'recipiente', 'bote', 'boite', 'rack', 'bottle', 'botella', 'lunch')],
    ['kitchen-baking', 'Pâtisserie', 'Repostería', re('baking', 'cake', 'mold', 'mould', 'molde', 'cookie', 'pastry', 'patisserie')],
    ['kitchen-utensils', 'Ustensiles', 'Utensilios', re('utensil', 'utensilio', 'spatula', 'whisk', 'tool', 'gadget', 'opener')],
  ],
  lighting: [
    ['lighting-strips', 'Rubans & guirlandes LED', 'Tiras y guirnaldas LED', re('strip', 'tira', 'ruban', 'string lights?', 'fairy', 'guirnalda', 'guirlande')],
    ['lighting-ceiling', 'Plafonniers & suspensions', 'Lámparas de techo', re('ceiling', 'chandelier', 'pendant', 'techo', 'plafonnier', 'suspension', 'colgante')],
    ['lighting-wall', 'Appliques', 'Apliques', re('wall light', 'wall lamp', 'sconce', 'aplique', 'applique')],
    ['lighting-bulbs', 'Ampoules', 'Bombillas', re('bulb', 'bombilla', 'ampoule')],
    ['lighting-lamps', 'Lampes à poser & lampadaires', 'Lámparas de mesa y pie', re('lamp', 'lampara', 'lampe', 'night light')],
  ],
  rugs: [
    ['rugs-bath', 'Tapis de bain', 'Alfombras de baño', re('bath', 'bano', 'shower')],
    ['rugs-door', 'Paillassons', 'Felpudos', re('door ?mat', 'doormat', 'felpudo', 'paillasson', 'entrance')],
    ['rugs-kitchen', 'Tapis de cuisine', 'Alfombras de cocina', re('kitchen', 'cocina', 'cuisine', 'anti fatigue')],
    ['rugs-living', 'Tapis de salon & chambre', 'Alfombras de salón', re('area rug', 'rug', 'alfombra', 'tapis', 'carpet')],
  ],
  'home-linen': [
    ['linen-curtains', 'Rideaux', 'Cortinas', re('curtain', 'cortina', 'rideau', 'drape', 'blind', 'valance')],
    ['linen-cushions', 'Coussins & housses', 'Cojines y fundas', re('cushion', 'pillow cover', 'pillow case', 'cojin', 'coussin', 'slipcover', 'sofa cover', 'chair cover', 'funda')],
    ['linen-towels', 'Serviettes', 'Toallas', re('towel', 'toalla', 'serviette')],
    ['linen-table', 'Linge de table', 'Mantelería', re('tablecloth', 'table runner', 'placemat', 'napkin', 'mantel', 'nappe')],
    ['linen-throws', 'Plaids & couvertures', 'Mantas', re('blanket', 'throw', 'manta', 'plaid', 'couverture')],
  ],
  'bed-linen': [
    ['bedlinen-duvet-covers', 'Housses de couette', 'Fundas nórdicas', re('duvet cover', 'comforter set', 'funda nordica', 'housse de couette', 'quilt')],
    ['bedlinen-sheets', 'Draps', 'Sábanas', re('sheet', 'sabana', 'drap')],
    ['bedlinen-pillowcases', 'Taies d’oreiller', 'Fundas de almohada', re('pillowcase', 'pillow case', 'funda de almohada', 'taie')],
    ['bedlinen-blankets', 'Couvertures', 'Mantas', re('blanket', 'manta', 'couverture', 'coverlet', 'bedspread', 'colcha')],
  ],
  'duvets-pillows': [
    ['pillows', 'Oreillers', 'Almohadas', re('pillow', 'almohada', 'oreiller', 'bolster')],
    ['duvets', 'Couettes', 'Edredones', re('duvet', 'comforter', 'edredon', 'couette', 'quilt', 'nordico')],
  ],
  chairs: [
    ['chairs-office', 'Chaises de bureau', 'Sillas de oficina', re('office', 'oficina', 'bureau', 'desk chair', 'escritorio', 'gaming')],
    ['chairs-dining', 'Chaises de salle à manger', 'Sillas de comedor', re('dining', 'comedor', 'salle a manger', 'kitchen')],
    ['chairs-stools', 'Tabourets', 'Taburetes', re('stool', 'taburete', 'tabouret')],
    ['chairs-armchairs', 'Fauteuils', 'Sillones', re('armchair', 'accent chair', 'recliner', 'sillon', 'fauteuil', 'lounge')],
  ],
  women: [
    ['women-dresses', 'Robes', 'Vestidos', re('dress', 'vestido', 'robe\\b', 'gown')],
    ['women-tops', 'Hauts', 'Tops y camisetas', re('top\\b', 'tops', 'shirt', 'blouse', 'tee\\b', 'camiseta', 'blusa', 'tank', 'tunic')],
    ['women-bottoms', 'Pantalons & jupes', 'Pantalones y faldas', re('pants', 'jeans', 'leggings?', 'skirt', 'shorts', 'pantalon', 'falda', 'trouser')],
    ['women-lingerie', 'Lingerie & nuit', 'Lencería y pijamas', re('bra\\b', 'bras\\b', 'panties', 'lingerie', 'underwear', 'pajama', 'pijama', 'sleepwear', 'socks', 'nightgown')],
    ['women-swim', 'Maillots de bain', 'Bañadores', re('swim', 'bikini', 'tankini', 'bathing suit', 'banador')],
  ],
  men: [
    ['men-shirts', 'T-shirts & chemises', 'Camisetas y camisas', re('shirt', 'tee\\b', 'camiseta', 'camisa', 'polo', 'tank')],
    ['men-bottoms', 'Pantalons & shorts', 'Pantalones y shorts', re('pants', 'jeans', 'shorts', 'trouser', 'pantalon', 'jogger')],
    ['men-underwear', 'Sous-vêtements & chaussettes', 'Ropa interior y calcetines', re('underwear', 'boxer', 'briefs', 'socks', 'calcetines', 'calzoncillos', 'pajama', 'pijama')],
    ['men-accessories', 'Accessoires homme', 'Accesorios hombre', re('belt', 'hat\\b', 'cap\\b', 'tie\\b', 'wallet', 'sunglasses', 'cinturon', 'gorra', 'gloves')],
  ],
  kids: [
    ['kids-girls', 'Fille', 'Niña', re('girls?\\b', 'nina', 'fille')],
    ['kids-boys', 'Garçon', 'Niño', re('boys?\\b', 'nino\\b', 'garcon')],
  ],
  outerwear: [
    ['outerwear-vests', 'Gilets sans manches', 'Chalecos', re('vest\\b', 'gilet', 'chaleco')],
    ['outerwear-coats', 'Manteaux & parkas', 'Abrigos y parkas', re('coat', 'parka', 'trench', 'abrigo', 'manteau', 'overcoat', 'poncho')],
    ['outerwear-jackets', 'Vestes & blousons', 'Chaquetas y cazadoras', re('jacket', 'blazer', 'chaqueta', 'cazadora', 'veste', 'blouson', 'windbreaker', 'anorak')],
  ],
  knitwear: [
    ['knit-cardigans', 'Gilets & cardigans', 'Cárdigans', re('cardigan')],
    ['knit-hoodies', 'Sweats à capuche', 'Sudaderas', re('hoodie', 'sweatshirt', 'sudadera')],
    ['knit-sweaters', 'Pulls', 'Jerséis', re('sweater', 'pullover', 'jumper', 'jersey', 'pull\\b', 'turtleneck')],
  ],
  'winter-accessories': [
    ['winter-hats', 'Bonnets', 'Gorros', re('beanie', 'hat\\b', 'hats', 'gorro', 'bonnet', 'cap\\b', 'earmuff')],
    ['winter-scarves', 'Écharpes', 'Bufandas', re('scarf', 'scarves', 'bufanda', 'echarpe', 'shawl', 'neck warmer', 'balaclava')],
    ['winter-gloves', 'Gants', 'Guantes', re('gloves?', 'mittens?', 'guantes', 'gants')],
  ],
  'baby-clothes': [
    ['babyclothes-sets', 'Ensembles', 'Conjuntos', re('set\\b', 'outfit', 'conjunto', 'ensemble')],
    ['babyclothes-bodies', 'Bodies & pyjamas', 'Bodies y pijamas', re('bodysuit', 'romper', 'onesie', 'jumpsuit', 'pajama', 'sleeper', 'body\\b', 'pijama')],
    ['babyclothes-shoes', 'Chaussons & chaussures', 'Zapatos', re('shoes?', 'booties', 'zapat', 'chaussons', 'socks')],
    ['babyclothes-dresses', 'Robes', 'Vestidos', re('dress', 'vestido', 'robe')],
  ],
  'personal-care': [
    ['care-hair', 'Coiffure', 'Peluquería', re('seche cheveux', 'lisseur', 'boucleur', 'hair dryer', 'secador', 'plancha de pelo', 'straightener', 'curl', 'brosse soufflante')],
    ['care-shaving', 'Rasage & tonte', 'Afeitado y corte', re('rasoir', 'tondeuse', 'shaver', 'trimmer', 'afeitadora', 'cortapelos', 'razor', 'clipper', 'epilateur', 'depiladora')],
    ['care-teeth', 'Hygiène dentaire', 'Higiene dental', re('brosse a dents', 'toothbrush', 'cepillo de dientes', 'dental', 'hydropulseur', 'irrigador')],
    ['care-health', 'Santé & bien-être', 'Salud y bienestar', re('tensiometre', 'thermometre', 'balance', 'pese personne', 'massage', 'masaje', 'bascula', 'humidif', 'oxymetre')],
  ],
  'appliance-parts': [
    ['parts-vacuum', 'Pièces aspirateur', 'Recambios de aspirador', re('vacuum', 'aspirateur', 'aspirador', 'roomba', 'dyson')],
    ['parts-fridge', 'Pièces froid', 'Recambios de frigorífico', re('fridge', 'refrigerator', 'freezer', 'frigorifico', 'refrigerateur')],
    ['parts-laundry', 'Pièces lavage', 'Recambios de lavado', re('washer', 'dryer', 'dishwasher', 'lave', 'lavadora', 'secadora', 'lavavajillas')],
    ['parts-cooking', 'Pièces cuisson & petit électro', 'Recambios de cocina', re('oven', 'stove', 'range', 'microwave', 'coffee', 'blender', 'horno', 'four\\b', 'cafe')],
  ],
  'home-cinema': [
    ['cinema-soundbars', 'Barres de son', 'Barras de sonido', re('barre de son', 'soundbar', 'sound bar', 'barra de sonido')],
    ['cinema-amps', 'Amplificateurs & récepteurs', 'Amplificadores y receptores', re('ampli', 'amplifier', 'receiver', 'receptor')],
    ['cinema-turntables', 'Platines & chaînes hi-fi', 'Tocadiscos y minicadenas', re('platine', 'turntable', 'tocadiscos', 'chaine hi', 'micro chaine', 'vinyl')],
    ['cinema-cables', 'Câbles & connectique', 'Cables y conectores', re('cable', 'adaptateur', 'adapter', 'adaptador', 'hdmi')],
    ['cinema-radio', 'Radios', 'Radios', re('radio')],
  ],
  speakers: [
    ['speakers-bluetooth', 'Enceintes Bluetooth', 'Altavoces Bluetooth', re('bluetooth', 'portable', 'inalambric', 'sans fil', 'wireless')],
    ['speakers-pc', 'Enceintes PC & studio', 'Altavoces de PC y estudio', re('pc\\b', 'computer', 'monitor', 'studio', 'usb', '2 1')],
  ],
  smartwatches: [
    ['watch-straps', 'Bracelets & accessoires', 'Correas y accesorios', re('band\\b', 'bands', 'strap', 'correa', 'case', 'chargeur', 'charger', 'protector', 'bracelet de')],
    ['watch-trackers', 'Bracelets d’activité', 'Pulseras de actividad', re('tracker', 'pulsera de actividad', 'bracelet connecte', 'fitbit')],
    ['watch-smart', 'Montres', 'Relojes inteligentes', re('watch', 'montre', 'reloj')],
  ],
  'music-instruments': [
    ['music-guitars', 'Guitares & cordes', 'Guitarras y cuerdas', re('guitar', 'guitarra', 'guitare', 'bass', 'ukulele', 'violin', 'string')],
    ['music-keys', 'Claviers & pianos', 'Teclados y pianos', re('piano', 'keyboard', 'midi', 'teclado')],
    ['music-drums', 'Percussions', 'Percusión', re('drum', 'percussion', 'cymbal', 'bateria', 'tambor', 'cajon')],
    ['music-wind', 'Instruments à vent', 'Instrumentos de viento', re('flute', 'saxophone', 'trumpet', 'clarinet', 'harmonica', 'reed')],
    ['music-accessories', 'Accessoires musique', 'Accesorios musicales', re('stand', 'case', 'strap', 'tuner', 'cable', 'pick', 'capo', 'soporte')],
  ],
  fitness: [
    ['fitness-weights', 'Haltères & poids', 'Pesas y mancuernas', re('dumbbell', 'kettlebell', 'weight', 'barbell', 'mancuerna', 'pesa', 'haltere')],
    ['fitness-yoga', 'Yoga & pilates', 'Yoga y pilates', re('yoga', 'pilates', 'mat\\b', 'foam roller', 'esterilla')],
    ['fitness-bands', 'Élastiques & accessoires', 'Bandas y accesorios', re('band', 'resistance', 'rope', 'banda', 'comba', 'strap', 'glove')],
    ['fitness-machines', 'Appareils de musculation', 'Máquinas', re('bench', 'machine', 'rack', 'bar\\b', 'trainer', 'banco', 'maquina')],
  ],
  cardio: [
    ['cardio-bikes', 'Vélos d’appartement', 'Bicicletas estáticas', re('bike', 'bicicleta', 'velo', 'spinning')],
    ['cardio-treadmills', 'Tapis de course', 'Cintas de correr', re('treadmill', 'cinta', 'tapis de course', 'walking pad')],
    ['cardio-ellipticals', 'Elliptiques & rameurs', 'Elípticas y remos', re('elliptical', 'eliptica', 'elliptique', 'rower', 'rowing', 'remo', 'rameur', 'stepper')],
  ],
  cycling: [
    ['cycling-lights', 'Éclairage vélo', 'Luces', re('light', 'luz', 'lumiere', 'eclairage', 'reflector')],
    ['cycling-helmets', 'Casques', 'Cascos', re('helmet', 'casco', 'casque')],
    ['cycling-bags', 'Sacoches & porte-bagages', 'Alforjas y portabultos', re('bag', 'bolsa', 'sacoche', 'rack', 'carrier', 'basket')],
    ['cycling-parts', 'Pièces & entretien', 'Piezas y mantenimiento', re('tire', 'tube', 'pedal', 'chain', 'brake', 'saddle', 'seat', 'pump', 'tool', 'rueda', 'sillin', 'freno', 'bomba', 'handlebar', 'grip')],
    ['cycling-clothing', 'Vêtements vélo', 'Ropa ciclista', re('jersey', 'shorts', 'gloves', 'shoes', 'jacket', 'maillot', 'culotte')],
  ],
  outdoor: [
    ['outdoor-tents', 'Tentes & couchage', 'Tiendas y sacos', re('tent', 'sleeping', 'tienda', 'saco de dormir', 'hammock', 'hamaca', 'mattress')],
    ['outdoor-bags', 'Sacs & gourdes', 'Mochilas y botellas', re('backpack', 'bag', 'bottle', 'mochila', 'botella', 'hydration')],
    ['outdoor-lights', 'Lampes & outils', 'Linternas y herramientas', re('flashlight', 'headlamp', 'lantern', 'knife', 'linterna', 'multitool', 'compass')],
    ['outdoor-cooking', 'Cuisine de camping', 'Cocina de camping', re('stove', 'cook', 'cooler', 'grill', 'utensil', 'hornillo', 'nevera')],
    ['outdoor-clothing', 'Vêtements & chaussures outdoor', 'Ropa y calzado outdoor', re('jacket', 'pants', 'boots', 'shoes', 'gloves', 'socks', 'hat')],
  ],
  sportswear: [
    ['sportswear-shoes', 'Chaussures de sport', 'Calzado deportivo', re('shoes?', 'sneakers?', 'cleats', 'zapatillas', 'boots')],
    ['sportswear-tops', 'Hauts de sport', 'Camisetas deportivas', re('shirt', 'jersey', 'top\\b', 'hoodie', 'jacket', 'bra\\b', 'camiseta', 'sweatshirt')],
    ['sportswear-bottoms', 'Bas de sport', 'Pantalones deportivos', re('shorts', 'pants', 'leggings', 'tights', 'pantalon', 'jogger')],
    ['sportswear-accessories', 'Chaussettes & accessoires', 'Calcetines y accesorios', re('socks', 'cap\\b', 'hat', 'gloves', 'headband', 'bag', 'calcetines')],
  ],
  'team-sports': [
    ['sport-football', 'Football', 'Fútbol', re('soccer', 'futbol', 'football')],
    ['sport-basketball', 'Basketball', 'Baloncesto', re('basket', 'baloncesto')],
    ['sport-baseball', 'Baseball & softball', 'Béisbol', re('baseball', 'softball', 'bat\\b')],
    ['sport-golf', 'Golf', 'Golf', re('golf')],
    ['sport-combat', 'Sports de combat', 'Deportes de contacto', re('boxing', 'boxeo', 'mma', 'karate', 'martial', 'punching')],
    ['sport-other-balls', 'Volley, hockey & autres', 'Voleibol, hockey y otros', re('volley', 'hockey', 'lacrosse', 'rugby', 'bowling', 'dart')],
  ],
  'racket-sports': [
    ['racket-tennis', 'Tennis', 'Tenis', re('tennis(?! de table)', 'tenis(?! de mesa)')],
    ['racket-padel', 'Padel', 'Pádel', re('padel')],
    ['racket-table', 'Tennis de table', 'Tenis de mesa', re('ping pong', 'table tennis', 'tenis de mesa')],
    ['racket-badminton', 'Badminton & squash', 'Bádminton y squash', re('badminton', 'squash', 'pickleball')],
  ],
  'water-sports': [
    ['water-swim', 'Natation', 'Natación', re('swim', 'goggles', 'natacion', 'bikini', 'trunks', 'banador')],
    ['water-boards', 'Planches & kayaks', 'Tablas y kayaks', re('paddle', 'surf', 'kayak', 'board', 'canoe', 'tabla')],
    ['water-diving', 'Plongée & snorkeling', 'Buceo y snorkel', re('snorkel', 'dive', 'diving', 'mask', 'fins', 'buceo', 'wetsuit')],
    ['water-fishing', 'Pêche & nautisme', 'Pesca y náutica', re('fishing', 'boat', 'marine', 'anchor', 'pesca', 'life jacket')],
  ],
  gardening: [
    ['garden-pots', 'Pots & jardinières', 'Macetas y jardineras', re('pot\\b', 'pots', 'planter', 'maceta', 'jardinera')],
    ['garden-seeds', 'Graines & plantes', 'Semillas y plantas', re('seed', 'semilla', 'graine', 'bulb', 'plant\\b', 'live')],
    ['garden-tools', 'Outils de jardin', 'Herramientas de jardín', re('pruner', 'shears', 'shovel', 'rake', 'tool', 'glove', 'trowel', 'tijera', 'pala', 'guantes')],
    ['garden-soil', 'Terreau, engrais & protection', 'Sustrato y abono', re('soil', 'fertilizer', 'abono', 'sustrato', 'pest', 'insect', 'weed', 'net\\b', 'greenhouse', 'invernadero')],
  ],
  pets: [
    ['pets-dogs', 'Chiens', 'Perros', re('dogs?\\b', 'puppy', 'perro', 'chien')],
    ['pets-cats', 'Chats', 'Gatos', re('cats?\\b', 'kitten', 'gato', 'chat\\b')],
    ['pets-fish', 'Aquariophilie', 'Acuariofilia', re('aquarium', 'fish', 'acuario', 'pez', 'reptile')],
    ['pets-small', 'Oiseaux & petits animaux', 'Aves y pequeños animales', re('bird', 'hamster', 'rabbit', 'chicken', 'pajaro', 'conejo', 'horse', 'guinea')],
  ],
  'garden-furniture': [
    ['outfurniture-seating', 'Chaises & fauteuils de jardin', 'Sillas de jardín', re('chair', 'silla', 'chaise', 'fauteuil', 'bench', 'banco', 'stool', 'lounger', 'tumbona')],
    ['outfurniture-tables', 'Tables de jardin', 'Mesas de jardín', re('table', 'mesa')],
    ['outfurniture-sets', 'Salons de jardin', 'Conjuntos de jardín', re('set\\b', 'conjunto', 'salon', 'sofa')],
    ['outfurniture-swings', 'Hamacs & balancelles', 'Hamacas y columpios', re('hammock', 'hamaca', 'swing', 'columpio', 'balancelle')],
    ['outfurniture-covers', 'Coussins & bâches', 'Cojines y fundas', re('cushion', 'cover', 'cojin', 'funda', 'housse')],
  ],
  barbecue: [
    ['bbq-grills', 'Barbecues & planchas', 'Barbacoas y planchas', re('barbecue(?! (?:tool|cover|accessor))', 'barbacoa', 'smoker', 'plancha', 'brasero')],
    ['bbq-accessories', 'Accessoires barbecue', 'Accesorios de barbacoa', re('tool', 'cover', 'brush', 'thermometer', 'accessor', 'funda', 'mat\\b', 'glove', 'tongs', 'grate', 'grill')],
  ],
  tools: [
    ['tools-power', 'Outillage électroportatif', 'Herramientas eléctricas', re('drill', 'saw\\b', 'sander', 'grinder', 'cordless', 'taladro', 'sierra', 'amoladora', 'lijadora', 'electric')],
    ['tools-hand', 'Outils à main', 'Herramientas manuales', re('wrench', 'plier', 'screwdriver', 'hammer', 'socket', 'llave', 'alicate', 'destornillador', 'martillo', 'hex', 'knife')],
    ['tools-measure', 'Mesure & traçage', 'Medición', re('measur', 'level\\b', 'laser', 'caliper', 'meter', 'medidor', 'nivel', 'tester')],
    ['tools-storage', 'Rangement d’outils', 'Almacenaje de herramientas', re('tool box', 'toolbox', 'tool bag', 'organizer', 'caja de herramientas', 'cabinet')],
    ['tools-consumables', 'Forets, lames & consommables', 'Brocas y consumibles', re('bits?\\b', 'blade', 'disc', 'broca', 'disco', 'sandpaper', 'nozzle')],
  ],
  joinery: [
    ['joinery-door-hardware', 'Poignées & serrures', 'Manillas y cerraduras', re('handle', 'knob', 'lock', 'manilla', 'cerradura', 'pomo', 'latch')],
    ['joinery-hinges', 'Charnières & ferrures', 'Bisagras y herrajes', re('hinge', 'bisagra', 'bracket', 'slide', 'soporte', 'escuadra')],
    ['joinery-fasteners', 'Visserie', 'Tornillería', re('screw', 'nail', 'bolt', 'nut\\b', 'anchor', 'tornillo', 'washer', 'rivet')],
    ['joinery-wood', 'Bois & panneaux', 'Madera y paneles', re('wood', 'madera', 'plywood', 'board', 'panel', 'trim', 'moulding')],
  ],
  'paint-flooring': [
    ['paint-paint', 'Peintures', 'Pinturas', re('paint(?! (?:brush|roller))', 'pintura', 'peinture', 'primer', 'stain', 'varnish', 'esmalte')],
    ['paint-tools', 'Pinceaux & rouleaux', 'Brochas y rodillos', re('brush', 'roller', 'brocha', 'rodillo', 'tray', 'spray gun', 'tape', 'cinta')],
    ['paint-wallpaper', 'Papiers peints & adhésifs', 'Papel pintado y vinilos', re('wallpaper', 'wall sticker', 'vinyl', 'papel pintado', 'vinilo', 'backsplash', 'peel and stick')],
    ['paint-floor', 'Sols & carrelage', 'Suelos y azulejos', re('floor', 'tile', 'suelo', 'azulejo', 'grout', 'laminate')],
  ],
  electrical: [
    ['electrical-sockets', 'Prises & interrupteurs', 'Enchufes e interruptores', re('outlet', 'socket', 'switch', 'plug', 'enchufe', 'interruptor', 'prise')],
    ['electrical-cables', 'Câbles & rallonges', 'Cables y alargadores', re('cable', 'wire', 'extension cord', 'alargador', 'cord')],
    ['electrical-lighting', 'Éclairage & LED', 'Iluminación', re('led', 'light', 'bulb', 'luz', 'bombilla')],
    ['electrical-protection', 'Tableaux, disjoncteurs & mesure', 'Cuadros y protección', re('breaker', 'fuse', 'panel', 'transformer', 'tester', 'disyuntor', 'relay', 'connector', 'terminal')],
  ],
  'bathroom-plumbing': [
    ['bath-showers', 'Douche', 'Ducha', re('shower', 'ducha', 'douche')],
    ['bath-faucets', 'Robinetterie', 'Grifería', re('faucet', 'tap\\b', 'grifo', 'robinet', 'valve')],
    ['bath-toilet', 'WC', 'Inodoro', re('toilet', 'wc\\b', 'inodoro', 'bidet')],
    ['bath-accessories', 'Accessoires de salle de bain', 'Accesorios de baño', re('towel', 'soap', 'holder', 'shelf', 'mirror', 'hook', 'drain', 'dispenser')],
  ],
  'air-conditioning': [
    ['aircon-fans', 'Ventilateurs', 'Ventiladores', re('fan\\b', 'fans', 'ventilador', 'ventilateur')],
    ['aircon-units', 'Climatiseurs & rafraîchisseurs', 'Aire acondicionado', re('climatiseur', 'air conditioner', 'aire acondicionado', 'cooler', 'rafraichisseur', 'climatizador')],
    ['aircon-air', 'Purificateurs & humidité', 'Purificadores y humedad', re('purifi', 'dehumidif', 'humidif', 'deshumid', 'filter', 'filtro')],
    ['aircon-ducts', 'Aération & gaines', 'Ventilación y conductos', re('vent\\b', 'duct', 'conducto', 'grille', 'extractor', 'aerateur')],
  ],
  'pretend-play': [
    ['play-costumes', 'Déguisements', 'Disfraces', re('costume', 'disfraz', 'deguisement', 'cosplay', 'dress up')],
    ['play-masks', 'Masques & accessoires', 'Máscaras y accesorios', re('mask', 'wig', 'mascara', 'peluca', 'hat', 'wand', 'sword', 'wings', 'crown')],
    ['play-sets', 'Jeux d’imitation', 'Juegos de imitación', re('kitchen', 'tool', 'doctor', 'play ?set', 'cocina', 'market', 'make ?up')],
  ],
  'outdoor-toys': [
    ['toys-water', 'Jeux d’eau & piscine', 'Juegos de agua', re('water', 'pool', 'agua', 'piscina', 'bubble', 'squirt')],
    ['toys-balls-sports', 'Ballons & jeux sportifs', 'Pelotas y deporte', re('ball', 'frisbee', 'kite', 'pelota', 'balon', 'dart', 'bow')],
    ['toys-rideons', 'Porteurs & véhicules', 'Correpasillos y vehículos', re('scooter', 'bike', 'ride on', 'trike', 'car\\b', 'patinete', 'coche')],
    ['toys-houses', 'Cabanes, toboggans & trampolines', 'Casetas y toboganes', re('tent', 'house', 'slide', 'swing', 'trampolin', 'tobogan', 'columpio')],
  ],
  'creative-play': [
    ['creative-drawing', 'Dessin & peinture', 'Dibujo y pintura', re('paint', 'draw', 'crayon', 'marker', 'color', 'pintura', 'dibujo', 'sketch')],
    ['creative-modeling', 'Pâte à modeler & slime', 'Plastilina y slime', re('slime', 'clay', 'dough', 'plastilina', 'sand')],
    ['creative-crafts', 'Kits créatifs & bijoux', 'Manualidades', re('craft', 'bead', 'kit\\b', 'jewelry', 'sewing', 'manualidad', 'sticker', 'origami')],
  ],
  nursery: [
    ['nursery-decor', 'Décoration de chambre', 'Decoración infantil', re('decor', 'wall', 'sticker', 'decal', 'poster', 'mobile', 'art\\b')],
    ['nursery-bedding', 'Linge de lit bébé', 'Ropa de cuna', re('blanket', 'sheet', 'swaddle', 'quilt', 'pillow', 'manta', 'sabana', 'sleeping bag')],
    ['nursery-furniture', 'Meubles & lits bébé', 'Muebles y cunas', re('crib', 'bassinet', 'dresser', 'changing', 'chair', 'cuna', 'mattress', 'shelf', 'storage')],
    ['nursery-lights', 'Veilleuses & babyphones', 'Luces y vigilabebés', re('night light', 'lamp', 'monitor', 'projector', 'sound machine')],
  ],
  'car-parts': [
    ['carparts-lights', 'Éclairage auto', 'Iluminación', re('light', 'headlight', 'lamp', 'bulb', 'led', 'faro', 'luz')],
    ['carparts-brakes', 'Freinage & suspension', 'Frenos y suspensión', re('brake', 'rotor', 'pad', 'shock', 'strut', 'suspension', 'freno', 'bearing')],
    ['carparts-engine', 'Moteur & filtres', 'Motor y filtros', re('engine', 'filter', 'pump', 'sensor', 'ignition', 'spark', 'gasket', 'radiator', 'motor', 'filtro', 'belt', 'valve')],
    ['carparts-body', 'Carrosserie & rétroviseurs', 'Carrocería y retrovisores', re('mirror', 'bumper', 'fender', 'grille', 'door', 'hood', 'spoiler', 'trim', 'emblem')],
  ],
  'car-equipment': [
    ['carequip-covers', 'Housses & tapis', 'Fundas y alfombrillas', re('cover', 'mat\\b', 'mats', 'funda', 'alfombrilla', 'liner')],
    ['carequip-organizers', 'Rangement & confort', 'Organización y confort', re('organizer', 'holder', 'storage', 'cushion', 'sunshade', 'organizador', 'soporte', 'trash')],
    ['carequip-decor', 'Accessoires & décoration', 'Accesorios y decoración', re('sticker', 'decal', 'emblem', 'key', 'charm', 'freshener', 'light')],
  ],
  'moto-equipment': [
    ['moto-helmets', 'Casques moto', 'Cascos de moto', re('helmet', 'casco', 'casque')],
    ['moto-clothing', 'Vêtements & protections', 'Ropa y protecciones', re('jacket', 'gloves?', 'boots', 'pants', 'armor', 'mask', 'chaqueta', 'guantes', 'goggles')],
    ['moto-parts', 'Pièces & accessoires moto', 'Piezas y accesorios', re('mirror', 'light', 'exhaust', 'lever', 'seat', 'handlebar', 'cover', 'brake', 'mount', 'grip', 'kit')],
  ],
  'car-tools': [
    ['cartools-jacks', 'Levage & remorquage', 'Elevación y remolque', re('jack\\b', 'lift', 'tow', 'ramp', 'winch', 'gato', 'hitch', 'strap')],
    ['cartools-battery', 'Batteries & chargeurs', 'Baterías y arrancadores', re('battery', 'charger', 'jump', 'bateria', 'cargador', 'inverter')],
    ['cartools-tires', 'Pneus & compresseurs', 'Neumáticos y compresores', re('tire', 'inflator', 'compressor', 'neumatico', 'wheel')],
    ['cartools-hand', 'Outils de réparation', 'Herramientas de reparación', re('tool', 'wrench', 'socket', 'plier', 'puller', 'scanner', 'kit', 'llave')],
  ],
  'car-care': [
    ['carcare-wash', 'Lavage', 'Lavado', re('wash', 'shampoo', 'foam', 'brush', 'towel', 'microfiber', 'sponge', 'lavado')],
    ['carcare-polish', 'Cire & polish', 'Cera y pulido', re('wax', 'polish', 'ceramic', 'coating', 'cera', 'scratch')],
    ['carcare-interior', 'Entretien intérieur', 'Interior', re('interior', 'leather', 'vacuum', 'upholstery', 'freshener', 'glass')],
    ['carcare-fluids', 'Huiles & liquides', 'Aceites y líquidos', re('oil', 'fluid', 'additive', 'coolant', 'aceite', 'grease', 'cleaner')],
  ],
};

// ── Exécution ────────────────────────────────────────────────────────────────
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? '')) throw new Error('Réservé à une base locale.');
const db = new pg.Client(process.env.DATABASE_URL);
await db.connect();
const q = async (sql, args) => (await db.query(sql, args)).rows;
const cats = new Map((await q('select id, code, "parentId" from categories')).map((c) => [c.code, c]));
const codeOf = new Map([...cats.values()].map((c) => [c.id, c.code]));
const products = (await q(`select p.id, p."categoryId", split_part(p.reference,'-',1) src, t.name, left(coalesce(t.description,''),300) description from products p
  join product_translations t on t."productId" = p.id and t.locale = 'fr' where p.status <> 'ARCHIVED' order by md5(p.reference)`))
  .map((p) => ({ ...p, code: codeOf.get(p.categoryId), n: norm(p.name), d: norm(p.description) }));

const target = new Map(); // id produit → code final
let moved = 0;
for (const p of products) {
  const move = MOVES.find(([from, , yes, no]) => from === p.code && yes.test(p.n) && !no?.test(p.n));
  let to = move?.[1] ?? (p.src === 'MXS' ? mxsStray(p) : null);
  if (!to && p.src === 'MXS' && (p.code === 'mice' || p.code === 'peripherals')) to = mxsType(p);
  if (to && to !== p.code) { target.set(p.id, to); moved++; }
}

const matches = (rule, p) => (rule === null ? true : rule instanceof RegExp ? rule.test(p.n) : rule(p.n, p));
const plan = []; // sous-rayons à remplir
for (const [parent, subs] of Object.entries(SPLITS)) {
  if (!cats.has(parent)) throw new Error(`Rayon introuvable : ${parent}`);
  const buckets = new Map(subs.map((s) => [s[0], []]));
  let rest = 0;
  for (const p of products) {
    if ((target.get(p.id) ?? p.code) !== parent) continue;
    const sub = subs.find((s) => matches(s[3], p));
    if (sub) buckets.get(sub[0]).push(p);
    else rest++;
  }
  for (const [i, [code, fr, es]] of subs.entries()) {
    const list = buckets.get(code);
    if (list.length < MIN_PRODUCTS && !cats.has(code)) { rest += list.length; continue; }
    plan.push({ parent, code, fr, es, position: i + 1, list });
    for (const p of list) target.set(p.id, code);
  }
  if (DRY && !SHOW) console.log(`${parent} : ${subs.map((s) => `${s[0]} ${buckets.get(s[0]).length}`).join(' · ')}${rest ? ` · reste ${rest}` : ''}`);
}

console.log(`Produits mal placés corrigés : ${moved} · sous-rayons : ${plan.length} · produits reclassés : ${target.size}`);
if (SHOW) {
  const list = plan.find((s) => s.code === SHOW)?.list ?? products.filter((p) => target.get(p.id) === SHOW);
  console.log(list.slice(0, 40).map((p) => `${p.src} ${p.name.slice(0, 110)}`).join('\n'));
}
if (DRY) { await db.end(); process.exit(0); }

const usedSlugs = new Set((await q('select locale, slug from category_translations')).map((r) => `${r.locale}:${r.slug}`));
const freeSlug = (locale, base) => { let s = base; let n = 2; while (usedSlugs.has(`${locale}:${s}`)) s = `${base}-${n++}`; usedSlugs.add(`${locale}:${s}`); return s; };

await db.query('begin');
try {
  // « Univers gaming » remonte d'un niveau : le menu peut alors afficher ses rayons et leurs sous-rayons.
  await db.query(`update categories set "parentId" = $1, position = 0, "updatedAt" = now() where code = 'gaming-pc'`, [cats.get('electronics').id]);
  for (const s of plan) {
    if (cats.has(s.code)) continue;
    const id = randomUUID();
    await db.query(`insert into categories (id, code, "parentId", position, status, "showOnHome", "updatedAt") values ($1,$2,$3,$4,'ACTIVE',false,now())`, [id, s.code, cats.get(s.parent).id, s.position]);
    for (const [locale, name] of [['fr', s.fr], ['es', s.es]]) {
      await db.query('insert into category_translations ("categoryId", locale, slug, name) values ($1,$2,$3,$4)', [id, locale, freeSlug(locale, slugify(name)), name]);
    }
    cats.set(s.code, { id, code: s.code });
  }
  const byCode = new Map();
  for (const [id, code] of target) (byCode.get(code) ?? byCode.set(code, []).get(code)).push(id);
  for (const [code, ids] of byCode) await db.query('update products set "categoryId" = $1, "updatedAt" = now() where id = any($2)', [cats.get(code).id, ids]);
  await db.query('commit');
} catch (e) { await db.query('rollback'); throw e; }
console.log('Appliqué.');
await db.end();
