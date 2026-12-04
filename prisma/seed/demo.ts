/**
 * Données de DÉMONSTRATION — développement et préproduction uniquement.
 * Tous les produits sont marqués isDemo = true et signalés comme tels dans la boutique.
 * Aucune commande, aucun avis, aucune vente n'est fabriqué : les sections « meilleures ventes »,
 * « tendances » et « mieux notés » restent vides tant qu'il n'y a pas d'activité réelle.
 */
import { normalizeSearchText, slugify } from '../../packages/shared/src/i18n';
import { prisma } from './client';
import { Prisma } from '../../generated/prisma/client';

type L = { fr: string; es: string };

/**
 * Vignettes des catégories : photos libres de droits Unsplash (licence Unsplash, usage commercial autorisé),
 * servies depuis leur CDN comme le recommande Unsplash. Recadrage carré pour les vignettes rondes.
 */
const CATEGORY_PHOTOS: Record<string, string> = {
  electronics: 'photo-1640958900125-69a904aae43d',
  computing: 'photo-1629131726692-1accd0c53ce0',
  phones: 'photo-1691256676376-357c3aa66c89',
  audio: 'photo-1638803782506-d975a6809f43',
  fashion: 'photo-1789110520302-3df8ce0410f0',
  outerwear: 'photo-1591047139829-d91aecb6caea',
  knitwear: 'photo-1601379327928-bedfaf9da2d0',
  shoes: 'photo-1789110519431-0a9bf0af5074',
  home: 'photo-1629949009765-40fc74c9ec21',
  decor: 'photo-1526198049595-f32cde2a219d',
  kitchen: 'photo-1571552879083-e93b6ea70d1d',
  beauty: 'photo-1584013544071-caee786e105b',
  sports: 'photo-1615343303847-443dd6167322',
};
const unsplash = (id: string, w: number, h: number) => `https://images.unsplash.com/${id}?w=${w}&h=${h}&fit=crop&auto=format&q=80`;
const categoryPhoto = (code: string) => (CATEGORY_PHOTOS[code] ? unsplash(CATEGORY_PHOTOS[code], 400, 400) : null);

/** Photos produits (2 vues par type d'article, format 4:5 des fiches) — Unsplash, sans marque lisible. */
const PRODUCT_PHOTOS: Record<string, [string, string]> = {
  laptop: ['photo-1543145223-1f9043516739', 'photo-1650265424401-9d34eecae180'],
  monitor: ['photo-1551739440-5dd934d3a94a', 'photo-1575318633968-0383e7d07ca0'],
  mouse: ['photo-1794485973921-52caa81a336c', 'photo-1703052399541-34d3bfa12e9c'],
  keyboard: ['photo-1617096819670-6de2869bbd2e', 'photo-1599356170802-dea0583b7cea'],
  phone: ['photo-1634403665481-74948d815f03', 'photo-1740721610016-ce8577141b78'],
  charger: ['photo-1583142485083-291557266e6a', 'photo-1770417999831-1c070eb628e6'],
  headphones: ['photo-1618366712010-f4ae9c647dcb', 'photo-1641048930621-ab5d225ae5b0'],
  speaker: ['photo-1520860100614-a714deb4805f', 'photo-1761384409444-2f8359d67a69'],
  coat: ['photo-1769689387719-f11faac08cbe', 'photo-1769689388217-c3c8fec7099d'],
  sweater: ['photo-1601379327928-bedfaf9da2d0', 'photo-1773747310662-e7cc9e681226'],
  boot: ['photo-1608256246200-53e635b5b65f', 'photo-1613673720017-56e42d90fee4'],
  vase: ['photo-1643569556871-91ec60671ed7', 'photo-1631125915902-d8abe9225ff2'],
  lamp: ['photo-1773895314378-61929a946fcc', 'photo-1667312939978-64cf31718a6e'],
  pan: ['photo-1606744478773-03f64191a0ea', 'photo-1579805625996-db7b60587362'],
  kettle: ['photo-1738520420636-a1591b84723e', 'photo-1748408082799-94daff13e792'],
  jar: ['photo-1768235146463-328c98e7234d', 'photo-1768235146491-a74a2d9ccea4'],
  bottle: ['photo-1602143407151-7111542de6e8', 'photo-1683383277379-644816d886e2'],
  ski: ['photo-1614358606268-aa86853578b4', 'photo-1760373899533-dcfe3baa5be0'],
};
const productPhoto = (art: string, i: number) => (PRODUCT_PHOTOS[art] ? unsplash(PRODUCT_PHOTOS[art][i], 800, 1000) : `/demo/${art}-${i + 1}.svg`);

/** Bannières de l'accueil (format large). */
const HERO_PHOTOS = {
  winter: unsplash('photo-1637370428718-8538273bded4', 2000, 900),
  tech: unsplash('photo-1758640920659-0bb864175983', 2000, 900),
};

const CATEGORIES: Array<{ code: string; parent?: string; name: L; desc?: L; icon?: string; home?: boolean; pos: number }> = [
  { code: 'electronics', name: { fr: 'Électronique', es: 'Electrónica' }, desc: { fr: 'Informatique, téléphonie et audio.', es: 'Informática, telefonía y audio.' }, icon: 'cpu', home: true, pos: 1 },
  { code: 'computing', parent: 'electronics', name: { fr: 'Informatique', es: 'Informática' }, pos: 1 },
  { code: 'laptops', parent: 'computing', name: { fr: 'Ordinateurs portables', es: 'Portátiles' }, pos: 1 },
  { code: 'monitors', parent: 'computing', name: { fr: 'Écrans', es: 'Monitores' }, pos: 2 },
  { code: 'peripherals', parent: 'computing', name: { fr: 'Périphériques', es: 'Periféricos' }, pos: 3 },
  { code: 'phones', parent: 'electronics', name: { fr: 'Téléphonie', es: 'Telefonía' }, pos: 2 },
  { code: 'smartphones', parent: 'phones', name: { fr: 'Smartphones', es: 'Smartphones' }, pos: 1 },
  { code: 'phone-accessories', parent: 'phones', name: { fr: 'Accessoires', es: 'Accesorios' }, pos: 2 },
  { code: 'audio', parent: 'electronics', name: { fr: 'Audio', es: 'Audio' }, pos: 3 },
  { code: 'fashion', name: { fr: 'Mode', es: 'Moda' }, desc: { fr: 'Vêtements et chaussures de saison.', es: 'Ropa y calzado de temporada.' }, icon: 'shirt', home: true, pos: 2 },
  { code: 'outerwear', parent: 'fashion', name: { fr: 'Manteaux & vestes', es: 'Abrigos y chaquetas' }, pos: 1 },
  { code: 'knitwear', parent: 'fashion', name: { fr: 'Mailles', es: 'Punto' }, pos: 2 },
  { code: 'shoes', parent: 'fashion', name: { fr: 'Chaussures', es: 'Calzado' }, pos: 3 },
  { code: 'home', name: { fr: 'Maison', es: 'Hogar' }, desc: { fr: 'Décoration, cuisine et art de vivre.', es: 'Decoración, cocina y estilo de vida.' }, icon: 'home', home: true, pos: 3 },
  { code: 'decor', parent: 'home', name: { fr: 'Décoration', es: 'Decoración' }, pos: 1 },
  { code: 'kitchen', parent: 'home', name: { fr: 'Cuisine', es: 'Cocina' }, pos: 2 },
  { code: 'beauty', name: { fr: 'Beauté & soins', es: 'Belleza y cuidado' }, icon: 'sparkles', home: true, pos: 4 },
  { code: 'sports', name: { fr: 'Sports & loisirs', es: 'Deportes y ocio' }, icon: 'mountain', home: true, pos: 5 },
];

type AttrDef = { code: string; type: 'TEXT' | 'NUMBER' | 'BOOLEAN' | 'OPTION' | 'MEASURE'; name: L; unit?: string; filterable?: boolean; axis?: boolean; options?: Array<{ code: string; label: L; swatch?: string }>; categories: string[]; required?: boolean; pos: number };

const ATTRIBUTES: AttrDef[] = [
  { code: 'processor', type: 'OPTION', name: { fr: 'Processeur', es: 'Procesador' }, filterable: true, categories: ['laptops'], required: true, pos: 1, options: [
    { code: 'n7', label: { fr: 'Nova N7', es: 'Nova N7' } }, { code: 'n9', label: { fr: 'Nova N9', es: 'Nova N9' } }, { code: 'a5', label: { fr: 'Arc A5', es: 'Arc A5' } }] },
  { code: 'ram', type: 'MEASURE', unit: 'Go', name: { fr: 'Mémoire vive', es: 'Memoria RAM' }, filterable: true, categories: ['laptops', 'smartphones'], pos: 2 },
  { code: 'storage', type: 'OPTION', name: { fr: 'Stockage', es: 'Almacenamiento' }, filterable: true, axis: true, categories: ['laptops', 'smartphones'], pos: 3, options: [
    { code: '128', label: { fr: '128 Go', es: '128 GB' } }, { code: '256', label: { fr: '256 Go', es: '256 GB' } }, { code: '512', label: { fr: '512 Go', es: '512 GB' } }, { code: '1024', label: { fr: '1 To', es: '1 TB' } }] },
  { code: 'screen_size', type: 'MEASURE', unit: '"', name: { fr: 'Taille d’écran', es: 'Tamaño de pantalla' }, filterable: true, categories: ['laptops', 'monitors', 'smartphones'], pos: 4 },
  { code: 'refresh_rate', type: 'MEASURE', unit: 'Hz', name: { fr: 'Fréquence', es: 'Frecuencia' }, filterable: true, categories: ['monitors'], pos: 5 },
  { code: 'wireless', type: 'BOOLEAN', name: { fr: 'Sans fil', es: 'Inalámbrico' }, filterable: true, categories: ['audio', 'peripherals'], pos: 6 },
  { code: 'battery_hours', type: 'MEASURE', unit: 'h', name: { fr: 'Autonomie', es: 'Autonomía' }, categories: ['audio', 'laptops'], pos: 7 },
  { code: 'color', type: 'OPTION', name: { fr: 'Couleur', es: 'Color' }, filterable: true, axis: true, categories: ['electronics', 'fashion', 'home', 'sports'], pos: 8, options: [
    { code: 'midnight', label: { fr: 'Bleu nuit', es: 'Azul noche' }, swatch: '#101B2D' }, { code: 'snow', label: { fr: 'Blanc neige', es: 'Blanco nieve' }, swatch: '#F5F8FC' },
    { code: 'glacier', label: { fr: 'Bleu glacier', es: 'Azul glaciar' }, swatch: '#A9DDF5' }, { code: 'graphite', label: { fr: 'Graphite', es: 'Grafito' }, swatch: '#3A4350' },
    { code: 'champagne', label: { fr: 'Champagne', es: 'Champán' }, swatch: '#C7A66A' }, { code: 'sand', label: { fr: 'Sable', es: 'Arena' }, swatch: '#D9CBB4' }] },
  { code: 'size', type: 'OPTION', name: { fr: 'Taille', es: 'Talla' }, filterable: true, axis: true, categories: ['outerwear', 'knitwear'], pos: 9, options: ['xs', 's', 'm', 'l', 'xl'].map((c) => ({ code: c, label: { fr: c.toUpperCase(), es: c.toUpperCase() } })) },
  { code: 'shoe_size', type: 'OPTION', name: { fr: 'Pointure', es: 'Número' }, filterable: true, axis: true, categories: ['shoes'], pos: 10, options: ['38', '39', '40', '41', '42', '43', '44'].map((c) => ({ code: c, label: { fr: c, es: c } })) },
  { code: 'material', type: 'OPTION', name: { fr: 'Matière', es: 'Material' }, filterable: true, categories: ['fashion', 'home'], pos: 11, options: [
    { code: 'wool', label: { fr: 'Laine mérinos', es: 'Lana merino' } }, { code: 'cashmere', label: { fr: 'Cachemire', es: 'Cachemira' } }, { code: 'down', label: { fr: 'Duvet', es: 'Plumón' } },
    { code: 'leather', label: { fr: 'Cuir', es: 'Cuero' } }, { code: 'ceramic', label: { fr: 'Céramique', es: 'Cerámica' } }, { code: 'steel', label: { fr: 'Acier inoxydable', es: 'Acero inoxidable' } }, { code: 'linen', label: { fr: 'Lin', es: 'Lino' } }] },
  { code: 'capacity_l', type: 'MEASURE', unit: 'L', name: { fr: 'Capacité', es: 'Capacidad' }, filterable: true, categories: ['kitchen'], pos: 12 },
  { code: 'volume_ml', type: 'MEASURE', unit: 'ml', name: { fr: 'Contenance', es: 'Contenido' }, categories: ['beauty'], pos: 13 },
  { code: 'weight_kg', type: 'MEASURE', unit: 'kg', name: { fr: 'Poids', es: 'Peso' }, categories: ['electronics', 'sports', 'home'], pos: 14 },
];

const BRANDS = ['Aurelis', 'Kestrel', 'Norrø', 'Velin', 'Solstra', 'Mirande', 'Halden'];

type Spec = Record<string, number | boolean | string | string[]>;
type ProductDef = {
  ref: string; cat: string; brand: string; name: L; short: L; desc: L; price: number; specs: Spec;
  variants?: Array<{ axes: Record<string, string>; delta?: number; stock: number }>; stock?: number; mode?: 'STOCKED' | 'MADE_TO_ORDER'; art: string; daysAgo: number;
};

const P: ProductDef[] = [
  { ref: 'NV-LT-001', cat: 'laptops', brand: 'Aurelis', art: 'laptop', daysAgo: 4, price: 149900,
    name: { fr: 'Aurelis Fjord 14', es: 'Aurelis Fjord 14' },
    short: { fr: 'Ultraportable 14" en aluminium, écran 2,8K, 18 h d’autonomie.', es: 'Ultraportátil de 14" en aluminio, pantalla 2,8K, 18 h de autonomía.' },
    desc: { fr: 'Châssis monobloc, clavier rétroéclairé silencieux et dalle 2,8K calibrée. Pensé pour travailler partout, sans compromis sur la finesse.', es: 'Chasis unibody, teclado retroiluminado silencioso y pantalla 2,8K calibrada. Diseñado para trabajar en cualquier lugar.' },
    specs: { processor: 'n7', ram: 16, screen_size: 14, battery_hours: 18, weight_kg: 1.2 },
    variants: [{ axes: { storage: '512', color: 'graphite' }, stock: 14 }, { axes: { storage: '1024', color: 'graphite' }, delta: 25000, stock: 6 }, { axes: { storage: '512', color: 'snow' }, stock: 3 }] },
  { ref: 'NV-LT-002', cat: 'laptops', brand: 'Kestrel', art: 'laptop', daysAgo: 20, price: 219900,
    name: { fr: 'Kestrel Summit 16 Pro', es: 'Kestrel Summit 16 Pro' },
    short: { fr: 'Station mobile 16" pour la création, 32 Go de mémoire.', es: 'Estación móvil de 16" para creación, 32 GB de memoria.' },
    desc: { fr: 'Processeur Nova N9, écran 16" 120 Hz couvrant 100 % DCI-P3, refroidissement silencieux.', es: 'Procesador Nova N9, pantalla de 16" a 120 Hz con 100 % DCI-P3 y refrigeración silenciosa.' },
    specs: { processor: 'n9', ram: 32, screen_size: 16, battery_hours: 12, weight_kg: 1.9 },
    variants: [{ axes: { storage: '1024', color: 'midnight' }, stock: 5 }] },
  { ref: 'NV-LT-003', cat: 'laptops', brand: 'Halden', art: 'laptop', daysAgo: 70, price: 89900,
    name: { fr: 'Halden Air 13', es: 'Halden Air 13' },
    short: { fr: 'L’essentiel, léger et endurant.', es: 'Lo esencial, ligero y duradero.' },
    desc: { fr: 'Un 13" sobre et fiable pour les études et le bureau.', es: 'Un 13" sobrio y fiable para estudios y oficina.' },
    specs: { processor: 'a5', ram: 8, screen_size: 13.3, battery_hours: 14, weight_kg: 1.1 },
    variants: [{ axes: { storage: '256', color: 'snow' }, stock: 0 }, { axes: { storage: '512', color: 'snow' }, delta: 12000, stock: 9 }] },
  { ref: 'NV-MN-001', cat: 'monitors', brand: 'Kestrel', art: 'monitor', daysAgo: 12, price: 54900,
    name: { fr: 'Écran Kestrel Vista 27" 4K', es: 'Monitor Kestrel Vista 27" 4K' },
    short: { fr: 'Dalle IPS 4K, USB-C 90 W, pied réglable.', es: 'Panel IPS 4K, USB-C 90 W, pie ajustable.' },
    desc: { fr: 'Couleurs fidèles et connexion à un seul câble pour un poste de travail épuré.', es: 'Colores fieles y conexión con un solo cable para un escritorio despejado.' },
    specs: { screen_size: 27, refresh_rate: 60, weight_kg: 5.8 }, stock: 11, variants: [{ axes: { color: 'graphite' }, stock: 11 }] },
  { ref: 'NV-MN-002', cat: 'monitors', brand: 'Solstra', art: 'monitor', daysAgo: 35, price: 42900,
    name: { fr: 'Solstra Arc 32" incurvé', es: 'Solstra Arc 32" curvo' },
    short: { fr: '165 Hz, QHD, incurvure 1500R.', es: '165 Hz, QHD, curvatura 1500R.' },
    desc: { fr: 'Immersion et fluidité pour le jeu comme pour le montage.', es: 'Inmersión y fluidez para jugar y editar.' },
    specs: { screen_size: 32, refresh_rate: 165, weight_kg: 7.1 }, variants: [{ axes: { color: 'midnight' }, stock: 4 }] },
  { ref: 'NV-PR-001', cat: 'peripherals', brand: 'Velin', art: 'keyboard', daysAgo: 9, price: 12900,
    name: { fr: 'Clavier Velin Quiet Mechanical', es: 'Teclado Velin Quiet Mechanical' },
    short: { fr: 'Mécanique silencieux, sans fil, 3 appareils.', es: 'Mecánico silencioso, inalámbrico, 3 dispositivos.' },
    desc: { fr: 'Interrupteurs lubrifiés, boîtier aluminium, autonomie de plusieurs semaines.', es: 'Interruptores lubricados, carcasa de aluminio, semanas de autonomía.' },
    specs: { wireless: true }, variants: [{ axes: { color: 'snow' }, stock: 30 }, { axes: { color: 'graphite' }, stock: 22 }] },
  { ref: 'NV-PR-002', cat: 'peripherals', brand: 'Velin', art: 'mouse', daysAgo: 50, price: 6900,
    name: { fr: 'Souris Velin Glide', es: 'Ratón Velin Glide' },
    short: { fr: 'Ergonomique, capteur 8K, recharge USB-C.', es: 'Ergonómico, sensor 8K, carga USB-C.' },
    desc: { fr: 'Prise en main naturelle et glisse précise sur toutes les surfaces.', es: 'Agarre natural y deslizamiento preciso en todas las superficies.' },
    specs: { wireless: true }, variants: [{ axes: { color: 'graphite' }, stock: 40 }] },
  { ref: 'NV-SP-001', cat: 'smartphones', brand: 'Norrø', art: 'phone', daysAgo: 2, price: 99900,
    name: { fr: 'Norrø Polar X', es: 'Norrø Polar X' },
    short: { fr: 'Écran 6,4" OLED, triple capteur, verre trempé arrière.', es: 'Pantalla OLED de 6,4", triple cámara, trasera de vidrio templado.' },
    desc: { fr: 'Photographie nocturne remarquable et cinq ans de mises à jour.', es: 'Fotografía nocturna excepcional y cinco años de actualizaciones.' },
    specs: { ram: 12, screen_size: 6.4, weight_kg: 0.19 },
    variants: [{ axes: { storage: '256', color: 'glacier' }, stock: 18 }, { axes: { storage: '512', color: 'glacier' }, delta: 15000, stock: 7 }, { axes: { storage: '256', color: 'midnight' }, stock: 12 }] },
  { ref: 'NV-SP-002', cat: 'smartphones', brand: 'Halden', art: 'phone', daysAgo: 45, price: 39900,
    name: { fr: 'Halden One', es: 'Halden One' },
    short: { fr: 'L’essentiel du smartphone, deux jours d’autonomie.', es: 'Lo esencial del smartphone, dos días de autonomía.' },
    desc: { fr: 'Un smartphone simple, robuste et durable.', es: 'Un smartphone sencillo, robusto y duradero.' },
    specs: { ram: 6, screen_size: 6.1, weight_kg: 0.17 }, variants: [{ axes: { storage: '128', color: 'snow' }, stock: 25 }] },
  { ref: 'NV-PA-001', cat: 'phone-accessories', brand: 'Norrø', art: 'charger', daysAgo: 15, price: 3900,
    name: { fr: 'Chargeur Norrø 45 W GaN', es: 'Cargador Norrø 45 W GaN' },
    short: { fr: 'Compact, deux ports USB-C.', es: 'Compacto, dos puertos USB-C.' },
    desc: { fr: 'Charge rapide pour téléphone et ordinateur portable.', es: 'Carga rápida para teléfono y portátil.' },
    specs: {}, variants: [{ axes: { color: 'snow' }, stock: 60 }] },
  { ref: 'NV-AU-001', cat: 'audio', brand: 'Solstra', art: 'headphones', daysAgo: 6, price: 29900,
    name: { fr: 'Casque Solstra Hush ANC', es: 'Auriculares Solstra Hush ANC' },
    short: { fr: 'Réduction de bruit adaptative, 40 h d’écoute.', es: 'Cancelación de ruido adaptativa, 40 h de escucha.' },
    desc: { fr: 'Arceau en cuir végétal et coussinets à mémoire de forme.', es: 'Diadema de cuero vegetal y almohadillas viscoelásticas.' },
    specs: { wireless: true, battery_hours: 40, weight_kg: 0.25 }, variants: [{ axes: { color: 'champagne' }, stock: 8 }, { axes: { color: 'midnight' }, stock: 15 }] },
  { ref: 'NV-AU-002', cat: 'audio', brand: 'Solstra', art: 'speaker', daysAgo: 80, price: 14900,
    name: { fr: 'Enceinte Solstra Pebble', es: 'Altavoz Solstra Pebble' },
    short: { fr: 'Portable, étanche IP67.', es: 'Portátil, resistente al agua IP67.' },
    desc: { fr: 'Un son ample dans un galet de 600 g.', es: 'Un sonido amplio en un guijarro de 600 g.' },
    specs: { wireless: true, battery_hours: 20, weight_kg: 0.6 }, variants: [{ axes: { color: 'glacier' }, stock: 2 }] },
  { ref: 'NV-OW-001', cat: 'outerwear', brand: 'Mirande', art: 'coat', daysAgo: 3, price: 34900,
    name: { fr: 'Doudoune Mirande Arctique', es: 'Plumífero Mirande Ártico' },
    short: { fr: 'Duvet responsable, déperlante, coupe longue.', es: 'Plumón responsable, repelente al agua, corte largo.' },
    desc: { fr: 'Chaleur légère et silhouette épurée pour les journées les plus froides.', es: 'Calor ligero y silueta depurada para los días más fríos.' },
    specs: { material: 'down' },
    variants: ['s', 'm', 'l', 'xl'].flatMap((s, i) => [{ axes: { size: s, color: 'midnight' }, stock: [4, 9, 7, 2][i]! }, { axes: { size: s, color: 'snow' }, stock: [2, 5, 0, 1][i]! }]) },
  { ref: 'NV-OW-002', cat: 'outerwear', brand: 'Mirande', art: 'coat', daysAgo: 28, price: 27900,
    name: { fr: 'Manteau Mirande Laine Double', es: 'Abrigo Mirande Lana Doble' },
    short: { fr: 'Laine mérinos, coupe droite.', es: 'Lana merino, corte recto.' },
    desc: { fr: 'Un classique intemporel, doublé et entièrement fini à la main.', es: 'Un clásico atemporal, forrado y acabado a mano.' },
    specs: { material: 'wool' }, variants: ['s', 'm', 'l'].map((s) => ({ axes: { size: s, color: 'sand' }, stock: 5 })) },
  { ref: 'NV-KN-001', cat: 'knitwear', brand: 'Mirande', art: 'sweater', daysAgo: 8, price: 18900,
    name: { fr: 'Pull Mirande Cachemire', es: 'Jersey Mirande Cachemira' },
    short: { fr: '100 % cachemire, col rond.', es: '100 % cachemira, cuello redondo.' },
    desc: { fr: 'Fil grade A, tricoté pour durer.', es: 'Hilo grado A, tejido para durar.' },
    specs: { material: 'cashmere' }, variants: ['xs', 's', 'm', 'l'].flatMap((s) => [{ axes: { size: s, color: 'glacier' }, stock: 6 }, { axes: { size: s, color: 'champagne' }, stock: 3 }]) },
  { ref: 'NV-SH-001', cat: 'shoes', brand: 'Halden', art: 'boot', daysAgo: 18, price: 21900,
    name: { fr: 'Bottines Halden Tundra', es: 'Botines Halden Tundra' },
    short: { fr: 'Cuir pleine fleur, semelle crantée.', es: 'Piel plena flor, suela dentada.' },
    desc: { fr: 'Imperméables, doublées, prêtes pour la neige.', es: 'Impermeables, forradas, listas para la nieve.' },
    specs: { material: 'leather' }, variants: ['39', '40', '41', '42', '43', '44'].map((s, i) => ({ axes: { shoe_size: s }, stock: [3, 6, 8, 8, 4, 1][i]! })) },
  { ref: 'NV-DC-001', cat: 'decor', brand: 'Velin', art: 'vase', daysAgo: 22, price: 7900,
    name: { fr: 'Vase Velin Glacier', es: 'Jarrón Velin Glaciar' },
    short: { fr: 'Céramique émaillée faite main.', es: 'Cerámica esmaltada hecha a mano.' },
    desc: { fr: 'Pièce unique : chaque émaillage varie légèrement.', es: 'Pieza única: cada esmaltado varía ligeramente.' },
    specs: { material: 'ceramic', weight_kg: 1.4 }, mode: 'MADE_TO_ORDER', variants: [{ axes: { color: 'glacier' }, stock: 0 }, { axes: { color: 'snow' }, stock: 0 }] },
  { ref: 'NV-DC-002', cat: 'decor', brand: 'Velin', art: 'lamp', daysAgo: 40, price: 15900,
    name: { fr: 'Lampe Velin Halo', es: 'Lámpara Velin Halo' },
    short: { fr: 'Lumière douce, variateur tactile.', es: 'Luz suave, regulador táctil.' },
    desc: { fr: 'Abat-jour en lin et base en acier brossé.', es: 'Pantalla de lino y base de acero cepillado.' },
    specs: { material: 'linen', weight_kg: 2.2 }, variants: [{ axes: { color: 'sand' }, stock: 7 }] },
  { ref: 'NV-KT-001', cat: 'kitchen', brand: 'Aurelis', art: 'kettle', daysAgo: 11, price: 11900,
    name: { fr: 'Bouilloire Aurelis Précision', es: 'Hervidor Aurelis Precisión' },
    short: { fr: 'Température au degré près, 1,2 L.', es: 'Temperatura al grado, 1,2 L.' },
    desc: { fr: 'Bec col de cygne pour le thé et le café filtre.', es: 'Pico de cuello de cisne para té y café de filtro.' },
    specs: { material: 'steel', capacity_l: 1.2, weight_kg: 1.1 }, variants: [{ axes: { color: 'midnight' }, stock: 16 }, { axes: { color: 'snow' }, stock: 10 }] },
  { ref: 'NV-KT-002', cat: 'kitchen', brand: 'Aurelis', art: 'pan', daysAgo: 60, price: 8900,
    name: { fr: 'Sauteuse Aurelis 28 cm', es: 'Sartén Aurelis 28 cm' },
    short: { fr: 'Inox 5 couches, tous feux.', es: 'Acero inoxidable de 5 capas, todos los fuegos.' },
    desc: { fr: 'Diffusion homogène de la chaleur et poignée froide.', es: 'Distribución uniforme del calor y mango frío.' },
    specs: { material: 'steel', capacity_l: 3.5, weight_kg: 1.6 }, variants: [{ axes: { color: 'graphite' }, stock: 13 }] },
  { ref: 'NV-BT-001', cat: 'beauty', brand: 'Norrø', art: 'bottle', daysAgo: 5, price: 4900,
    name: { fr: 'Sérum Norrø Eau Glaciaire', es: 'Sérum Norrø Agua Glaciar' },
    short: { fr: 'Hydratation intense, acide hyaluronique.', es: 'Hidratación intensa, ácido hialurónico.' },
    desc: { fr: 'Texture légère, sans parfum ajouté.', es: 'Textura ligera, sin perfume añadido.' },
    specs: { volume_ml: 30 }, stock: 35 },
  { ref: 'NV-BT-002', cat: 'beauty', brand: 'Norrø', art: 'jar', daysAgo: 33, price: 3900,
    name: { fr: 'Crème Norrø Barrière Froid', es: 'Crema Norrø Barrera Frío' },
    short: { fr: 'Protège et apaise les peaux exposées au froid.', es: 'Protege y calma la piel expuesta al frío.' },
    desc: { fr: 'Formule riche aux céramides.', es: 'Fórmula rica en ceramidas.' },
    specs: { volume_ml: 50 }, stock: 20 },
  { ref: 'NV-SP-101', cat: 'sports', brand: 'Kestrel', art: 'ski', daysAgo: 7, price: 59900,
    name: { fr: 'Skis Kestrel Alpine 172', es: 'Esquís Kestrel Alpine 172' },
    short: { fr: 'Polyvalents piste et hors-piste.', es: 'Polivalentes en pista y fuera de pista.' },
    desc: { fr: 'Noyau bois et carres renforcées pour une accroche précise.', es: 'Núcleo de madera y cantos reforzados para un agarre preciso.' },
    specs: { weight_kg: 3.4 }, variants: [{ axes: { color: 'glacier' }, stock: 4 }] },
  { ref: 'NV-SP-102', cat: 'sports', brand: 'Halden', art: 'bottle', daysAgo: 25, price: 2900,
    name: { fr: 'Gourde isotherme Halden 750 ml', es: 'Botella isotérmica Halden 750 ml' },
    short: { fr: 'Garde au chaud 12 h, au froid 24 h.', es: 'Mantiene caliente 12 h y frío 24 h.' },
    desc: { fr: 'Acier inoxydable à double paroi.', es: 'Acero inoxidable de doble pared.' },
    specs: { weight_kg: 0.35 }, variants: [{ axes: { color: 'midnight' }, stock: 50 }, { axes: { color: 'glacier' }, stock: 42 }, { axes: { color: 'champagne' }, stock: 0 }] },
];

const json = (v: unknown) => v as Prisma.InputJsonValue;

export async function seedDemo() {
  if (process.env.NODE_ENV === 'production') throw new Error('Le seed de démonstration est interdit en production.');

  // ── Marchés, taxes, livraison (configuration de démonstration à valider) ──
  const markets = [
    { code: 'FR', name: 'France', countryCodes: ['FR', 'MC'], defaultLocale: 'fr', locales: ['fr', 'es'], timezone: 'Europe/Paris', isDefault: true, vat: 2000 },
    { code: 'ES', name: 'España', countryCodes: ['ES'], defaultLocale: 'es', locales: ['es', 'fr'], timezone: 'Europe/Madrid', isDefault: false, vat: 2100 },
  ];
  for (const m of markets) {
    const { vat, ...data } = m;
    const market = await prisma.market.upsert({ where: { code: m.code }, create: { ...data, displayCurrency: 'EUR', transactionCurrency: 'EUR', pricesIncludeTax: true }, update: {} });
    await prisma.taxRate.upsert({ where: { marketId_taxCategory: { marketId: market.id, taxCategory: 'standard' } }, create: { marketId: market.id, taxCategory: 'standard', name: m.code === 'FR' ? 'TVA' : 'IVA', rateBps: vat }, update: {} });
    let zone = await prisma.shippingZone.findFirst({ where: { marketId: market.id } });
    zone ??= await prisma.shippingZone.create({ data: { marketId: market.id, name: `${m.name} (démo)`, countryCodes: m.countryCodes } });
    const methods = [
      { code: 'standard', carrier: 'demo-carrier', translations: { fr: { name: 'Livraison standard (démo)' }, es: { name: 'Envío estándar (demo)' } }, priceAmount: 490, freeOverAmount: 6000, minDays: 3, maxDays: 5, position: 0 },
      { code: 'express', carrier: 'demo-carrier', translations: { fr: { name: 'Livraison express (démo)' }, es: { name: 'Envío exprés (demo)' } }, priceAmount: 1290, freeOverAmount: null, minDays: 1, maxDays: 2, position: 1 },
    ];
    for (const sm of methods) {
      await prisma.shippingMethod.upsert({ where: { zoneId_code: { zoneId: zone.id, code: sm.code } }, create: { ...sm, zoneId: zone.id, currency: 'EUR', translations: json(sm.translations), trackingUrlTemplate: null }, update: {} });
    }
  }

  // ── Catégories ──
  const catIds = new Map<string, string>();
  for (const c of CATEGORIES) {
    const cat = await prisma.category.upsert({
      where: { code: c.code },
      create: { code: c.code, parentId: c.parent ? catIds.get(c.parent) : null, icon: c.icon, position: c.pos, showOnHome: !!c.home, imageUrl: categoryPhoto(c.code) },
      update: {},
    });
    // Base déjà semée : remplace seulement une vignette vide ou une illustration de démo (/demo/…), jamais une image choisie dans l'admin.
    const photo = categoryPhoto(c.code);
    if (photo && (!cat.imageUrl || cat.imageUrl.startsWith('/demo/'))) await prisma.category.update({ where: { id: cat.id }, data: { imageUrl: photo } });
    catIds.set(c.code, cat.id);
    for (const locale of ['fr', 'es'] as const) {
      await prisma.categoryTranslation.upsert({
        where: { categoryId_locale: { categoryId: cat.id, locale } },
        create: { categoryId: cat.id, locale, name: c.name[locale], slug: slugify(c.name[locale]), description: c.desc?.[locale], seoTitle: `${c.name[locale]} | NOVAVOX` },
        update: {},
      });
    }
  }

  // ── Attributs ──
  const attrIds = new Map<string, { id: string; type: string; options: Map<string, string> }>();
  for (const a of ATTRIBUTES) {
    const attr = await prisma.attribute.upsert({
      where: { code: a.code },
      create: { code: a.code, dataType: a.type, unit: a.unit, isFilterable: !!a.filterable, isVariantAxis: !!a.axis, position: a.pos },
      update: {},
    });
    for (const locale of ['fr', 'es'] as const) await prisma.attributeTranslation.upsert({ where: { attributeId_locale: { attributeId: attr.id, locale } }, create: { attributeId: attr.id, locale, name: a.name[locale] }, update: {} });
    const options = new Map<string, string>();
    for (const [pos, o] of (a.options ?? []).entries()) {
      const opt = await prisma.attributeOption.upsert({ where: { attributeId_code: { attributeId: attr.id, code: o.code } }, create: { attributeId: attr.id, code: o.code, position: pos, swatch: o.swatch }, update: {} });
      for (const locale of ['fr', 'es'] as const) await prisma.attributeOptionTranslation.upsert({ where: { optionId_locale: { optionId: opt.id, locale } }, create: { optionId: opt.id, locale, label: o.label[locale] }, update: {} });
      options.set(o.code, opt.id);
    }
    for (const c of a.categories) {
      await prisma.categoryAttribute.upsert({ where: { categoryId_attributeId: { categoryId: catIds.get(c)!, attributeId: attr.id } }, create: { categoryId: catIds.get(c)!, attributeId: attr.id, isRequired: !!a.required, position: a.pos }, update: {} });
    }
    attrIds.set(a.code, { id: attr.id, type: a.type, options });
  }

  // ── Marques ──
  const brandIds = new Map<string, string>();
  for (const b of BRANDS) brandIds.set(b, (await prisma.brand.upsert({ where: { slug: slugify(b) }, create: { name: b, slug: slugify(b) }, update: {} })).id);

  // ── Fournisseur de démonstration ──
  let supplier = await prisma.supplier.findFirst({ where: { name: 'Fournisseur démo Nord' } });
  supplier ??= await prisma.supplier.create({ data: { name: 'Fournisseur démo Nord', countryCode: 'FR', currency: 'EUR', leadTimeDays: 7, internalNotes: 'Données de démonstration' } });

  // ── Produits ──
  for (const def of P) {
    const existing = await prisma.product.findUnique({ where: { reference: def.ref }, select: { id: true } });
    if (existing) {
      // Base déjà semée : remplace les illustrations de démo (/demo/…) par les photos, sans toucher aux images ajoutées dans l'admin.
      for (const img of await prisma.productImage.findMany({ where: { productId: existing.id, url: { startsWith: '/demo/' } } })) {
        const i = img.position === 1 ? 1 : 0;
        await prisma.productImage.update({ where: { id: img.id }, data: { url: productPhoto(def.art, i) } });
      }
      continue;
    }
    const publishedAt = new Date(Date.now() - def.daysAgo * 86_400_000);
    const product = await prisma.product.create({
      data: {
        reference: def.ref, categoryId: catIds.get(def.cat)!, brandId: brandIds.get(def.brand), status: 'PUBLISHED', publishedAt, isDemo: true, fulfillmentMode: def.mode ?? 'STOCKED',
        translations: { create: (['fr', 'es'] as const).map((locale) => ({ locale, name: def.name[locale], slug: slugify(def.name[locale]), shortDescription: def.short[locale], description: def.desc[locale], seoTitle: `${def.name[locale]} | NOVAVOX`.slice(0, 70), seoDescription: def.short[locale].slice(0, 160) })) },
        images: { create: [0, 1].map((i) => ({ url: productPhoto(def.art, i), position: i, alt: json({ fr: `${def.name.fr} — visuel de démonstration`, es: `${def.name.es} — imagen de demostración` }) })) },
      },
    });
    // Caractéristiques produit
    for (const [code, value] of Object.entries(def.specs)) {
      const a = attrIds.get(code)!;
      if (a.type === 'OPTION') await prisma.attributeValue.create({ data: { attributeId: a.id, productId: product.id, optionId: a.options.get(String(value)) } });
      else if (a.type === 'BOOLEAN') await prisma.attributeValue.create({ data: { attributeId: a.id, productId: product.id, valueBoolean: Boolean(value) } });
      else await prisma.attributeValue.create({ data: { attributeId: a.id, productId: product.id, valueNumber: new Prisma.Decimal(Number(value)) } });
    }
    const variants = def.variants ?? [{ axes: {}, stock: def.stock ?? 0 }];
    for (const [pos, v] of variants.entries()) {
      const suffix = Object.values(v.axes).join('-').toUpperCase();
      const variant = await prisma.productVariant.create({
        data: {
          productId: product.id, sku: suffix ? `${def.ref}-${suffix}` : def.ref, priceAmount: def.price + (v.delta ?? 0), position: pos, isDefault: pos === 0,
          inventory: def.mode === 'MADE_TO_ORDER' ? undefined : { create: { quantity: v.stock, alertThreshold: 3 } },
        },
      });
      for (const [code, opt] of Object.entries(v.axes)) {
        const a = attrIds.get(code)!;
        await prisma.attributeValue.create({ data: { attributeId: a.id, variantId: variant.id, optionId: a.options.get(opt) } });
      }
      if (v.stock > 0 && def.mode !== 'MADE_TO_ORDER') await prisma.stockMovement.create({ data: { variantId: variant.id, type: 'RECEIPT', quantity: v.stock, reference: 'SEED-DEMO', note: 'Stock de démonstration' } });
    }
    await prisma.productSource.create({ data: { productId: product.id, supplierId: supplier.id, externalReference: `SUP-${def.ref}`, costAmount: Math.round(def.price * 0.55), currency: 'EUR', mode: def.mode ?? 'STOCKED', isPrimary: true } });
    // Texte de recherche (toutes langues)
    const cat = CATEGORIES.find((c) => c.code === def.cat)!;
    const parent = CATEGORIES.find((c) => c.code === cat.parent);
    for (const locale of ['fr', 'es'] as const) {
      const text = normalizeSearchText([def.name[locale], def.brand, def.ref, cat.name.fr, cat.name.es, parent?.name.fr ?? '', parent?.name.es ?? '', def.short[locale]].join(' '));
      await prisma.productTranslation.update({ where: { productId_locale: { productId: product.id, locale } }, data: { searchText: text } });
    }
  }

  // ── Synonymes de recherche multilingues ──
  const synonyms = [['portable', 'laptop', 'portatil', 'ordinateur portable', 'ordenador portatil'], ['telephone', 'smartphone', 'movil', 'mobile'], ['ecran', 'moniteur', 'monitor', 'pantalla'], ['casque', 'auriculares', 'ecouteurs'], ['chaussures', 'bottines', 'zapatos', 'botines'], ['doudoune', 'plumifero', 'manteau', 'abrigo'], ['pull', 'jersey', 'sueter']];
  if ((await prisma.searchSynonym.count()) === 0) await prisma.searchSynonym.createMany({ data: synonyms.map((terms) => ({ terms })) });

  // ── Promotions de démonstration ──
  const winterStart = new Date(Date.now() - 2 * 86_400_000);
  if (!(await prisma.promotion.findFirst({ where: { name: 'DÉMO — Hiver mode' } }))) {
    await prisma.promotion.create({
      data: {
        name: 'DÉMO — Hiver mode', type: 'PERCENTAGE', scope: 'CATEGORY', value: 1500, startsAt: winterStart, endsAt: new Date(Date.now() + 20 * 86_400_000),
        translations: json({ fr: { label: 'Hiver −15 %' }, es: { label: 'Invierno −15 %' } }),
        categories: { create: [{ categoryId: catIds.get('outerwear')! }] },
      },
    });
    await prisma.promotion.create({
      data: {
        name: 'DÉMO — Code bienvenue', code: 'BIENVENUE10', type: 'PERCENTAGE', scope: 'ORDER', value: 1000, minSubtotal: 5000, usageLimitPerUser: 1, stackable: true, startsAt: winterStart,
        translations: json({ fr: { label: 'Bienvenue −10 %' }, es: { label: 'Bienvenida −10 %' } }),
      },
    });
  }

  // ── Contenus éditoriaux ──
  await prisma.campaign.upsert({
    where: { key: 'winter_arctic' },
    create: {
      key: 'winter_arctic', season: 'winter', theme: 'arctic', status: 'ACTIVE', position: 0, imageUrl: HERO_PHOTOS.winter, primaryUrl: '/categorie/mode', secondaryUrl: '/promotions',
      translations: json({
        fr: { eyebrow: 'Collection Hiver', title: 'L’excellence du shopping, à portée de main.', description: 'Une sélection pensée pour la saison froide : matières nobles, technologie discrète, livraison suivie.', primaryLabel: 'Découvrir la mode', secondaryLabel: 'Voir les offres', imageAlt: 'Personne en tenue d’hiver dans un paysage enneigé' },
        es: { eyebrow: 'Colección Invierno', title: 'La excelencia de comprar, al alcance de la mano.', description: 'Una selección pensada para la temporada fría: materiales nobles, tecnología discreta, envío con seguimiento.', primaryLabel: 'Descubrir la moda', secondaryLabel: 'Ver ofertas', imageAlt: 'Persona con ropa de invierno en un paisaje nevado' },
      }),
    },
    update: {},
  });
  await prisma.campaign.upsert({
    where: { key: 'tech_essentials' },
    create: {
      key: 'tech_essentials', season: 'winter', theme: 'arctic', status: 'ACTIVE', position: 1, imageUrl: HERO_PHOTOS.tech, primaryUrl: '/categorie/electronique',
      translations: json({
        fr: { eyebrow: 'Technologie', title: 'Des outils précis, pensés pour durer.', description: 'Ordinateurs, audio et accessoires sélectionnés pour leur fiabilité.', primaryLabel: 'Explorer l’électronique', imageAlt: 'Bureau équipé d’un ordinateur portable et d’accessoires' },
        es: { eyebrow: 'Tecnología', title: 'Herramientas precisas, pensadas para durar.', description: 'Ordenadores, audio y accesorios seleccionados por su fiabilidad.', primaryLabel: 'Explorar la electrónica', imageAlt: 'Escritorio con un portátil y accesorios' },
      }),
    },
    update: {},
  });

  let coll = await prisma.collection.findUnique({ where: { slug: 'grand-froid' } });
  if (!coll) {
    const ids = (await prisma.product.findMany({ where: { reference: { in: ['NV-OW-001', 'NV-KN-001', 'NV-SH-001', 'NV-BT-002', 'NV-SP-102', 'NV-AU-001'] } }, select: { id: true } })).map((p) => p.id);
    coll = await prisma.collection.create({ data: { slug: 'grand-froid', imageUrl: HERO_PHOTOS.winter, translations: json({ fr: { name: 'Grand froid', description: 'L’essentiel pour affronter l’hiver.' }, es: { name: 'Frío intenso', description: 'Lo esencial para afrontar el invierno.' } }), products: { create: ids.map((productId, position) => ({ productId, position })) } } });
  } else if (coll.imageUrl?.startsWith('/demo/')) {
    coll = await prisma.collection.update({ where: { id: coll.id }, data: { imageUrl: HERO_PHOTOS.winter } });
  }

  // Base déjà semée : bannières encore en illustration de démo → photos (texte alternatif mis à jour).
  const heroAlt: Record<string, { url: string; fr: string; es: string }> = {
    winter_arctic: { url: HERO_PHOTOS.winter, fr: 'Personne en tenue d’hiver dans un paysage enneigé', es: 'Persona con ropa de invierno en un paisaje nevado' },
    tech_essentials: { url: HERO_PHOTOS.tech, fr: 'Bureau équipé d’un ordinateur portable et d’accessoires', es: 'Escritorio con un portátil y accesorios' },
  };
  for (const [key, h] of Object.entries(heroAlt)) {
    const c = await prisma.campaign.findUnique({ where: { key } });
    if (!c?.imageUrl.startsWith('/demo/')) continue;
    const tr = c.translations as Record<'fr' | 'es', Record<string, string>>;
    await prisma.campaign.update({ where: { key }, data: { imageUrl: h.url, translations: json({ fr: { ...tr.fr, imageAlt: h.fr }, es: { ...tr.es, imageAlt: h.es } }) } });
  }

  const sections: Array<{ key: string; source: 'NEW_ARRIVALS' | 'PROMOTIONS' | 'BEST_SELLERS' | 'TRENDING' | 'TOP_RATED' | 'COLLECTION'; fr: string; es: string; pos: number; collectionId?: string }> = [
    { key: 'new_arrivals', source: 'NEW_ARRIVALS', fr: 'Nouveautés', es: 'Novedades', pos: 1 },
    { key: 'deals', source: 'PROMOTIONS', fr: 'Offres du moment', es: 'Ofertas del momento', pos: 2 },
    { key: 'winter_collection', source: 'COLLECTION', fr: 'Collection Grand froid', es: 'Colección Frío intenso', pos: 3, collectionId: coll.id },
    { key: 'best_sellers', source: 'BEST_SELLERS', fr: 'Meilleures ventes', es: 'Más vendidos', pos: 4 },
    { key: 'trending', source: 'TRENDING', fr: 'Tendances', es: 'Tendencias', pos: 5 },
    { key: 'top_rated', source: 'TOP_RATED', fr: 'Les mieux notés', es: 'Mejor valorados', pos: 6 },
  ];
  for (const s of sections) {
    await prisma.homeSection.upsert({ where: { key: s.key }, create: { key: s.key, source: s.source, position: s.pos, collectionId: s.collectionId, maxItems: 8, translations: json({ fr: { title: s.fr }, es: { title: s.es } }) }, update: {} });
  }

  if ((await prisma.announcement.count()) === 0) {
    await prisma.announcement.create({ data: { position: 0, translations: json({ fr: { text: 'Environnement de démonstration — les commandes utilisent un paiement de test.' }, es: { text: 'Entorno de demostración: los pedidos utilizan un pago de prueba.' } }) } });
    await prisma.announcement.create({ data: { position: 1, linkUrl: '/promotions', translations: json({ fr: { text: 'Livraison standard offerte dès 60 € (configuration démo).' }, es: { text: 'Envío estándar gratuito desde 60 € (configuración demo).' } }) } });
  }

  // ── Pages éditoriales (contenus à faire valider — voir QUESTIONS.md) ──
  const todo = { fr: '> **À compléter** : ce contenu doit être rédigé et validé par NOVAVOX (informations légales réelles).', es: '> **Por completar**: este contenido debe ser redactado y validado por NOVAVOX.' };
  const pages = [
    { key: 'about', fr: ['a-propos', 'À propos'], es: ['sobre-nosotros', 'Sobre nosotros'], body: { fr: 'NOVAVOX sélectionne et vend directement un catalogue généraliste premium : électronique, mode, maison, beauté et loisirs.\n\n' + todo.fr, es: 'NOVAVOX selecciona y vende directamente un catálogo generalista premium.\n\n' + todo.es } },
    { key: 'faq', fr: ['faq', 'Questions fréquentes'], es: ['preguntas-frecuentes', 'Preguntas frecuentes'], body: { fr: '## Comment suivre ma commande ?\nDepuis votre espace client, rubrique Commandes.\n\n## Quels moyens de paiement ?\nCeux affichés lors du paiement pour votre pays.\n\n' + todo.fr, es: '## ¿Cómo sigo mi pedido?\nDesde su área de cliente, sección Pedidos.\n\n## ¿Qué medios de pago?\nLos mostrados durante el pago para su país.\n\n' + todo.es } },
    { key: 'legal', fr: ['mentions-legales', 'Mentions légales'], es: ['aviso-legal', 'Aviso legal'], body: todo },
    { key: 'terms', fr: ['conditions-generales-de-vente', 'Conditions générales de vente'], es: ['condiciones-generales-de-venta', 'Condiciones generales de venta'], body: todo },
    { key: 'shipping', fr: ['livraison-et-retours', 'Livraison et retours'], es: ['envios-y-devoluciones', 'Envíos y devoluciones'], body: { fr: 'Les modes, délais et tarifs de livraison affichés au paiement sont ceux réellement configurés pour votre pays.\n\n' + todo.fr, es: 'Los métodos, plazos y tarifas de envío mostrados en el pago son los configurados para su país.\n\n' + todo.es } },
    { key: 'privacy', fr: ['confidentialite', 'Politique de confidentialité'], es: ['privacidad', 'Política de privacidad'], body: todo },
  ];
  for (const p of pages) {
    await prisma.contentPage.upsert({ where: { key: p.key }, create: { key: p.key, isPublished: true, translations: json({ fr: { slug: p.fr[0], title: p.fr[1], body: p.body.fr }, es: { slug: p.es[0], title: p.es[1], body: p.body.es } }) }, update: {} });
  }

  await prisma.setting.upsert({ where: { key: 'returns.policy' }, create: { key: 'returns.policy', value: json({ days: 14, demo: true }) }, update: {} });
  await prisma.setting.upsert({ where: { key: 'payments.methods' }, create: { key: 'payments.methods', value: json([{ provider: 'test', method: 'card', label: { fr: 'Carte (paiement de test)', es: 'Tarjeta (pago de prueba)' }, testMode: true }]) }, update: {} });
  await prisma.setting.upsert({ where: { key: 'support.contact' }, create: { key: 'support.contact', value: json({ email: 'support@novavox.local', hours: { fr: 'Lun–ven, 9 h–18 h (démo)', es: 'Lun–vie, 9–18 h (demo)' } }) }, update: {} });

  // Client de démonstration
  if (!(await prisma.user.findUnique({ where: { email: 'client.demo@novavox.local' } }))) {
    const argon2 = await import('argon2');
    await prisma.user.create({ data: { email: 'client.demo@novavox.local', firstName: 'Camille', lastName: 'Démo', emailVerifiedAt: new Date(), passwordHash: await argon2.hash('ClientDemo2026', { type: argon2.argon2id }), wishlists: { create: { name: 'Mes favoris', isDefault: true } } } });
  }
  console.log('✓ Données de démonstration (isDemo)');
}
