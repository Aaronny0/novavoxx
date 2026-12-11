// Enrichit les produits importés depuis la collecte Amazon.es (références AMZ-<ASIN>) :
//  - fiche technique (attributs affichés dans « Caractéristiques ») : fabricant, référence, dimensions,
//    pays d'origine, piles, état, écran, processeur, mémoire, stockage, puissance, capacité, couleur, poids ;
//  - description et description courte rédigées par NOVAVOX en fr / es à partir de ces faits
//    (les textes marketing d'Amazon ne sont pas repris) ;
//  - poids de la variante (calcul des frais de port).
//
//   node --env-file=.env scripts/enrich-amazon-es.mjs
//
// Idempotent : à relancer après chaque synchronisation (npm run catalog:sync-amazon le fait).
// Rien n'est inventé : une information absente de la fiche collectée n'apparaît pas.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { parse } from 'csv-parse/sync';
import pg from 'pg';
import { cpuOf } from './lib/cpu.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['amazon-es-collecte', 'amazon-es-collecte-antigravity'].map((d) => join(ROOT, d)).filter((d) => existsSync(d));

const json = (s) => { try { return JSON.parse(s || '[]'); } catch { return []; } };
const clean = (s) => String(s ?? '').replace(/[‎‏]/g, '').replace(/\s+/g, ' ').replace(/\s*:\s*$/, '').trim();
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slug = (s) => norm(s).replace(/ /g, '-');
const num = (s) => Number(String(s).replace(',', '.'));
const fmt = (n, locale) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n);

// ── Fiches collectées, indexées par ASIN (dernière fiche « ok » retenue) ──────
const fiches = new Map();
for (const dir of DIRS) {
  for (const name of readdirSync(dir).filter((n) => /^fiches(_bs_\w+)?\.csv$/.test(n))) {
    for (const f of parse(readFileSync(join(dir, name), 'utf8'), { columns: true, delimiter: ';', bom: true, relax_quotes: true, skip_empty_lines: true })) {
      if (f.statut === 'ok') fiches.set(f.asin, { ...f, dir });
    }
  }
}

// ── Tableau technique relu dans la page enregistrée (html/<ASIN>.html) ───────
// Certaines collectes ne remplissent pas `caracteristiques` alors que la page sauvegardée contient
// le tableau d'Amazon : « Detalles del producto », « Información técnica » et le résumé produit.
const htmlText = (s) => clean(s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lrm;|&rlm;/g, ''));
const section = (html, id) => {
  const i = html.indexOf(`id="${id}"`);
  return i < 0 ? '' : html.slice(i, i + 60000);
};
function htmlSpecs(f) {
  const file = join(f.dir, 'html', `${f.asin}.html`);
  if (!existsSync(file)) return [];
  const html = readFileSync(file, 'utf8');
  const out = [];
  // Liste « Libellé : valeur »
  const bullets = section(html, 'detailBullets_feature_div');
  for (const m of bullets.matchAll(/<span class="a-text-bold">([\s\S]*?)<\/span>\s*<span[^>]*>([\s\S]*?)<\/span>/g)) {
    out.push({ libelle: htmlText(m[1]).replace(/[\s:]+$/, ''), valeur: htmlText(m[2]) });
  }
  // Tableaux (en-tête + cellule, ou deux cellules)
  for (const id of ['productOverview_feature_div', 'prodDetails', 'productDetails_techSpec_section_1', 'productDetails_detailBullets_sections1']) {
    for (const row of section(html, id).matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
      const cells = [...row[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => htmlText(c[1]));
      if (cells.length === 2 && cells[0] && cells[1] && cells[0].length <= 60) out.push({ libelle: cells[0], valeur: cells[1] });
    }
  }
  return out;
}

// ── Traductions de valeurs fréquentes ────────────────────────────────────────
const COUNTRIES = {
  china: ['Chine', 'China'], espana: ['Espagne', 'España'], alemania: ['Allemagne', 'Alemania'], francia: ['France', 'Francia'],
  italia: ['Italie', 'Italia'], portugal: ['Portugal', 'Portugal'], polonia: ['Pologne', 'Polonia'], 'reino unido': ['Royaume-Uni', 'Reino Unido'],
  'estados unidos': ['États-Unis', 'Estados Unidos'], japon: ['Japon', 'Japón'], 'corea del sur': ['Corée du Sud', 'Corea del Sur'], taiwan: ['Taïwan', 'Taiwán'],
  vietnam: ['Viêt Nam', 'Vietnam'], india: ['Inde', 'India'], turquia: ['Turquie', 'Turquía'], tailandia: ['Thaïlande', 'Tailandia'], malasia: ['Malaisie', 'Malasia'],
  indonesia: ['Indonésie', 'Indonesia'], mexico: ['Mexique', 'México'], 'republica checa': ['République tchèque', 'República Checa'], hungria: ['Hongrie', 'Hungría'],
  rumania: ['Roumanie', 'Rumanía'], bangladesh: ['Bangladesh', 'Bangladés'], pakistan: ['Pakistan', 'Pakistán'], camboya: ['Cambodge', 'Camboya'],
  'paises bajos': ['Pays-Bas', 'Países Bajos'], belgica: ['Belgique', 'Bélgica'], suiza: ['Suisse', 'Suiza'], austria: ['Autriche', 'Austria'], suecia: ['Suède', 'Suecia'],
  dinamarca: ['Danemark', 'Dinamarca'], filipinas: ['Philippines', 'Filipinas'], 'hong kong': ['Hong Kong', 'Hong Kong'], israel: ['Israël', 'Israel'], marruecos: ['Maroc', 'Marruecos'],
};
const COLORS = {
  negro: ['Noir', 'Negro'], blanco: ['Blanc', 'Blanco'], azul: ['Bleu', 'Azul'], rojo: ['Rouge', 'Rojo'], verde: ['Vert', 'Verde'], gris: ['Gris', 'Gris'],
  plata: ['Argent', 'Plata'], plateado: ['Argent', 'Plateado'], dorado: ['Doré', 'Dorado'], oro: ['Or', 'Oro'], rosa: ['Rose', 'Rosa'], morado: ['Violet', 'Morado'],
  lila: ['Lilas', 'Lila'], amarillo: ['Jaune', 'Amarillo'], naranja: ['Orange', 'Naranja'], beige: ['Beige', 'Beige'], marron: ['Marron', 'Marrón'],
  transparente: ['Transparent', 'Transparente'], multicolor: ['Multicolore', 'Multicolor'], medianoche: ['Minuit', 'Medianoche'], grafito: ['Graphite', 'Grafito'],
  black: ['Noir', 'Negro'], white: ['Blanc', 'Blanco'], blue: ['Bleu', 'Azul'], red: ['Rouge', 'Rojo'], green: ['Vert', 'Verde'], grey: ['Gris', 'Gris'], gray: ['Gris', 'Gris'], silver: ['Argent', 'Plata'],
};
const BATTERIES = (v) => {
  let fr = v, es = v;
  const m = /^(\d+)\s+(.+?)\s+necesaria\(s\)(?:,\s*(incluida\(s\)))?/i.exec(v);
  if (m) {
    const type = /no est[áa]ndar/i.test(m[2]) ? 'batterie spécifique' : m[2].replace(/^Pilas?\s*/i, 'pile ').replace(/^Bater[íi]as?\s*/i, 'batterie ');
    fr = `${m[1]} ${type} nécessaire(s)${m[3] ? ', incluse(s)' : ''}`;
  }
  return [fr, es];
};
const condition = (f) => (/reacondicionad|renewed/i.test(f.titre) || /^refurbished-/.test(f.categorie) || f.categorie === 'Amazon Renewed' ? ['Reconditionné', 'Reacondicionado'] : ['Neuf', 'Nuevo']);

// ── Extraction des faits ─────────────────────────────────────────────────────
const TABLE = [
  [/^fabricante$/i, 'manufacturer'],
  [/^(n[úu]mero de modelo(?: del producto)?|referencia del fabricante)$/i, 'model_number'],
  [/^dimensiones del producto$/i, 'dimensions'],
  [/^dimensiones del paquete$/i, 'package_dimensions'],
  [/^pa[íi]s(?:\/regi[óo]n)? de origen$/i, 'country_of_origin'],
  [/^pilas$/i, 'batteries'],
  [/^peso del producto$/i, 'weight'],
  [/^color$/i, 'color'],
  [/^material$/i, 'material'],
];
const CPU = /(Apple M\d(?: Pro| Max)?|Intel\s*Core\s*Ultra\s*\d+(?:\s*\d{3}[A-Z]?)?|Intel\s*Core\s*i\d[\s-]*\d{4,5}[A-Z]{0,2}|Core\s*i\d[\s-]*\d{4,5}[A-Z]{0,2}|Core\s*i\d|Intel\s*(?:Celeron\s*)?N\d{2,4}|Celeron\s*N?\d+|AMD\s*Ryzen\s*(?:AI\s*)?\d\s*(?:PRO\s*)?\d{3,4}\w*|Ryzen\s*\d\s*\d{3,4}\w*|Ryzen\s*\d|Snapdragon\s*X\s*\w*(?:\s*\w+)?|MediaTek\s*\w+|Apple A\d{2}(?: Pro| Bionic)?)/i;
const COMPUTING = /^(laptops|desktops|gaming-pc|tablets|refurbished-computing|smartphones|refurbished-phones|monitors|tvs|smartwatches)$/;

function facts(f) {
  const out = {};
  for (const c of [...json(f.caracteristiques), ...htmlSpecs(f)]) {
    const label = clean(c.libelle);
    const value = clean(c.valeur);
    if (!value || /desconocido|^-$/.test(value)) continue;
    const hit = TABLE.find(([re]) => re.test(label));
    if (hit && !out[hit[1]]) out[hit[1]] = value;
  }
  const bullets = json(f.puces).map(String);
  for (const b of bullets) {
    const m = /^(Color|Material)\s*:\s*(.{1,40})$/i.exec(b.trim());
    if (m && !out[m[1].toLowerCase()]) out[m[1].toLowerCase()] = m[2].trim();
  }
  const text = [f.titre, ...bullets].join(' \n ');
  if (COMPUTING.test(f.categorie)) {
    const screen = /(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:"|''|”|pulgadas|inch|pouces)/i.exec(text);
    if (screen && num(screen[1]) >= 1 && num(screen[1]) <= 100) out.screen_size = num(screen[1]);
    const ram = /(\d{1,3})\s*GB\s*(?:de\s*)?(?:RAM|memoria|(?:LP)?DDR\d)/i.exec(text) ?? /RAM\s*:?\s*(\d{1,3})\s*GB/i.exec(text);
    if (ram && num(ram[1]) <= 256) out.ram = num(ram[1]);
    const sto = /(\d(?:[.,]\d)?)\s*TB\s*(?:SSD|HDD|eMMC)?|(\d{2,4})\s*(?:GB\s*(?:de\s*)?(?:SSD|eMMC|HDD|almacenamiento|ROM)|(?:GB)?\s*SSD)/i.exec(text)
      ?? (/(?:refurbished-phones|smartphones|tablets)/.test(f.categorie) ? /\b(64|128|256|512)\s*GB\b/i.exec(f.titre) : null);
    if (sto) out.storage = sto[0].includes('TB') ? `${sto[1].replace('.', ',')} To` : `${sto[2] ?? sto[1]} Go`;
    const cpu = CPU.exec(text);
    if (cpu) out.processor = cpu[1].replace(/\s+/g, ' ').replace(/-/g, ' ').trim();
    else {
      // Noms récents ou abrégés que l'expression ci-dessus ne connaît pas (chip M5, Core 5 120U, R7 5825U…).
      const found = cpuOf({ title: f.titre, specs: json(f.caracteristiques), bullets });
      if (found) out.processor = found;
    }
  }
  const watt = /(\d{2,5})\s*(?:W|vatios)\b/i.exec(text);
  if (watt && !COMPUTING.test(f.categorie)) out.power_w = num(watt[1]);
  const litres = /(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:L|litros)\b/i.exec(f.titre);
  if (litres && num(litres[1]) > 0 && num(litres[1]) < 1000) out.capacity_l = num(litres[1]);
  // Poids : « Peso del producto » sinon la partie poids de « Dimensions du colis » (… ; 1,59 kg).
  const w = (out.weight ?? /;\s*([\d.,]+\s*(?:kg|g))\s*$/i.exec(out.package_dimensions ?? '')?.[1])
    ?.replace(/\s*kilogramos?\b/i, ' kg').replace(/\s*gramos?\b/i, ' g');
  if (w) {
    const m = /([\d.,]+)\s*(kg|g)/i.exec(w);
    if (m) { const g = num(m[1].replace(/\.(?=\d{3})/, '')) * (m[2].toLowerCase() === 'kg' ? 1000 : 1); if (g > 0 && g < 500000) out.weight_g = Math.round(g); }
  }
  if (out.package_dimensions) out.package_dimensions = out.package_dimensions.replace(/;\s*[\d.,]+\s*(?:kg|g)\s*$/i, '').trim();
  if (out.dimensions) out.dimensions = out.dimensions.replace(/;\s*[\d.,]+\s*(?:kg|g)\s*$/i, '').trim();
  out.condition = condition(f);
  return out;
}

// --check : couverture de la fiche technique par collecte, sans toucher à la base.
if (process.argv.includes('--check')) {
  const KEYS = ['manufacturer', 'model_number', 'dimensions', 'package_dimensions', 'country_of_origin', 'batteries', 'weight_g', 'color', 'material'];
  const stats = {};
  for (const f of fiches.values()) {
    const s = (stats[f.dir.split(/[\\/]/).pop()] ??= { fiches: 0, sans_fiche_technique: 0, sans_avant: 0 });
    const n = (x) => KEYS.filter((k) => x[k] != null).length;
    s.fiches++;
    if (n(facts(f)) === 0) s.sans_fiche_technique++;
    if (n(facts({ ...f, dir: '' })) === 0) s.sans_avant++;
  }
  console.log(stats);
  process.exit(0);
}

// ── Base ─────────────────────────────────────────────────────────────────────
const db = new pg.Client(process.env.DATABASE_URL);
await db.connect();

// Attributs texte de la fiche technique (créés une fois). [code, type, unité, fr, es, position]
const ATTRS = [
  ['condition', 'TEXT', null, 'État', 'Estado', 50],
  ['manufacturer', 'TEXT', null, 'Fabricant', 'Fabricante', 51],
  ['model_number', 'TEXT', null, 'Référence fabricant', 'Referencia del fabricante', 52],
  ['power_w', 'MEASURE', 'W', 'Puissance', 'Potencia', 60],
  ['dimensions', 'TEXT', null, 'Dimensions du produit', 'Dimensiones del producto', 70],
  ['package_dimensions', 'TEXT', null, 'Dimensions du colis', 'Dimensiones del paquete', 71],
  ['batteries', 'TEXT', null, 'Piles', 'Pilas', 72],
  ['country_of_origin', 'TEXT', null, 'Pays d’origine', 'País de origen', 73],
];
const attrId = new Map((await db.query('select id, code from attributes')).rows.map((r) => [r.code, r.id]));
for (const [code, type, unit, fr, es, position] of ATTRS) {
  if (attrId.has(code)) continue;
  const id = randomUUID();
  await db.query(`insert into attributes (id, code, "dataType", unit, "isFilterable", "isComparable", "isVariantAxis", position) values ($1,$2,$3,$4,false,true,false,$5)`, [id, code, type, unit, position]);
  await db.query(`insert into attribute_translations ("attributeId", locale, name) values ($1,'fr',$2),($1,'es',$3)`, [id, fr, es]);
  attrId.set(code, id);
}
const OWNED = ['condition', 'manufacturer', 'model_number', 'power_w', 'dimensions', 'package_dimensions', 'batteries', 'country_of_origin', 'screen_size', 'ram', 'storage', 'color', 'material', 'capacity_l', 'weight_kg', 'processor'];

const optionCache = new Map();
async function optionId(code, label) {
  const attributeId = attrId.get(code);
  const key = `${code}:${slug(label[0])}`;
  if (optionCache.has(key)) return optionCache.get(key);
  let id = (await db.query('select id from attribute_options where "attributeId"=$1 and code=$2', [attributeId, slug(label[0])])).rows[0]?.id;
  if (!id) {
    id = randomUUID();
    const pos = Number((await db.query('select count(*) from attribute_options where "attributeId"=$1', [attributeId])).rows[0].count) + 1;
    await db.query('insert into attribute_options (id, "attributeId", code, position) values ($1,$2,$3,$4)', [id, attributeId, slug(label[0]), pos]);
    await db.query(`insert into attribute_option_translations ("optionId", locale, label) values ($1,'fr',$2),($1,'es',$3)`, [id, label[0], label[1]]);
  }
  optionCache.set(key, id);
  return id;
}

const products = (await db.query(`
  select p.id, p.reference, b.name brand, c.code cat,
         (select name from category_translations where "categoryId"=c.id and locale='fr') cat_fr,
         (select name from category_translations where "categoryId"=c.id and locale='es') cat_es
  from products p join categories c on c.id=p."categoryId" left join brands b on b.id=p."brandId"
  where p.reference like 'AMZ-%' and p.status <> 'ARCHIVED'
    and ($1::text[] is null or p.reference = any($1))`, [process.env.ENRICH_REFS?.split(',') ?? null])).rows;

const T = {
  fr: { colon: ' : ', screen: 'Écran', cpu: 'Processeur', ram: 'Mémoire vive', storage: 'Stockage', power: 'Puissance', capacity: 'Capacité', color: 'Couleur', material: 'Matière', weight: 'Poids', dims: 'Dimensions', model: 'Référence', inch: 'pouces',
    intro: (b, c, s) => `${s === 'Neuf' ? 'Article neuf' : 'Article reconditionné'}${b ? ` de la marque ${b}` : ''}, proposé dans notre rayon « ${c} ».`,
    order: 'Disponible sur commande : le délai de livraison est indiqué au moment de l’achat.', keys: 'Points clés', specs: 'La fiche technique complète figure dans la rubrique « Caractéristiques ».', photos: '*Photos non contractuelles.*' },
  es: { colon: ': ', screen: 'Pantalla', cpu: 'Procesador', ram: 'Memoria RAM', storage: 'Almacenamiento', power: 'Potencia', capacity: 'Capacidad', color: 'Color', material: 'Material', weight: 'Peso', dims: 'Dimensiones', model: 'Referencia', inch: 'pulgadas',
    intro: (b, c, s) => `${s === 'Nuevo' ? 'Artículo nuevo' : 'Artículo reacondicionado'}${b ? ` de la marca ${b}` : ''}, disponible en nuestra sección «${c}».`,
    order: 'Disponible bajo pedido: el plazo de entrega se indica en el momento de la compra.', keys: 'Puntos clave', specs: 'La ficha técnica completa figura en la sección «Características».', photos: '*Fotos no contractuales.*' },
};

let done = 0, missing = 0;
for (const p of products) {
  const f = fiches.get(p.reference.slice(4));
  if (!f) { missing++; continue; }
  const x = facts(f);
  const color = x.color ? (COLORS[norm(x.color)] ?? [x.color, x.color]) : null;
  const country = x.country_of_origin ? (COUNTRIES[norm(x.country_of_origin)] ?? [x.country_of_origin, x.country_of_origin]) : null;

  await db.query('begin');
  try {
    // Fiche technique : on remplace les valeurs gérées par ce script.
    await db.query(`delete from attribute_values where "productId"=$1 and "attributeId" = any($2)`, [p.id, OWNED.map((c) => attrId.get(c)).filter(Boolean)]);
    const put = (code, v) => db.query(`insert into attribute_values (id, "attributeId", "productId", "optionId", "valueText", "valueNumber", "valueI18n") values ($1,$2,$3,$4,$5,$6,$7)`,
      [randomUUID(), attrId.get(code), p.id, v.option ?? null, v.text ?? null, v.number ?? null, v.i18n ? JSON.stringify(v.i18n) : null]);
    await put('condition', { i18n: { fr: x.condition[0], es: x.condition[1] } });
    if (x.manufacturer) await put('manufacturer', { text: x.manufacturer });
    if (x.model_number) await put('model_number', { text: x.model_number });
    if (x.screen_size && attrId.has('screen_size')) await put('screen_size', { number: x.screen_size });
    if (x.processor && attrId.has('processor')) await put('processor', { option: await optionId('processor', [x.processor, x.processor]) });
    if (x.ram && attrId.has('ram')) await put('ram', { number: x.ram });
    if (x.storage && attrId.has('storage')) await put('storage', { option: await optionId('storage', [x.storage, x.storage.replace(' Go', ' GB').replace(' To', ' TB')]) });
    if (x.power_w) await put('power_w', { number: x.power_w });
    if (x.capacity_l && attrId.has('capacity_l')) await put('capacity_l', { number: x.capacity_l });
    if (color && attrId.has('color')) await put('color', { option: await optionId('color', color) });
    if (x.material && attrId.has('material')) await put('material', { option: await optionId('material', [x.material, x.material]) });
    if (x.weight_g && attrId.has('weight_kg')) await put('weight_kg', { number: Math.round(x.weight_g / 10) / 100 });
    if (x.dimensions) await put('dimensions', { text: x.dimensions });
    if (x.package_dimensions) await put('package_dimensions', { text: x.package_dimensions });
    if (x.batteries) { const [fr, es] = BATTERIES(x.batteries); await put('batteries', { i18n: { fr, es } }); }
    if (country) await put('country_of_origin', { i18n: { fr: country[0], es: country[1] } });
    if (!p.brand && x.manufacturer && x.manufacturer.length <= 40) {
      const name = /^[A-Z0-9-]{2,}$/.test(x.manufacturer) && x.manufacturer.length > 3 ? x.manufacturer[0] + x.manufacturer.slice(1).toLowerCase() : x.manufacturer;
      let b = (await db.query('select id, name from brands where slug=$1', [slug(name)])).rows[0];
      if (!b) { b = { id: randomUUID(), name }; await db.query('insert into brands (id, name, slug) values ($1,$2,$3)', [b.id, name, slug(name)]); }
      await db.query('update products set "brandId"=$1 where id=$2', [b.id, p.id]);
      p.brand = b.name;
    }
    if (x.weight_g) await db.query('update product_variants set "weightGrams"=$1 where "productId"=$2', [x.weight_g, p.id]);

    // Textes rédigés à partir des faits.
    for (const [locale, i, cat, cond] of [['fr', 0, p.cat_fr, x.condition[0]], ['es', 1, p.cat_es, x.condition[1]]]) {
      const t = T[locale];
      const keys = [
        x.screen_size && `**${t.screen}**${t.colon}${fmt(x.screen_size, locale)} ${t.inch}`,
        x.processor && `**${t.cpu}**${t.colon}${x.processor}`,
        x.ram && `**${t.ram}**${t.colon}${x.ram} ${locale === 'fr' ? 'Go' : 'GB'}`,
        x.storage && `**${t.storage}**${t.colon}${locale === 'fr' ? x.storage : x.storage.replace(' Go', ' GB').replace(' To', ' TB')}`,
        x.power_w && `**${t.power}**${t.colon}${fmt(x.power_w, locale)} W`,
        x.capacity_l && `**${t.capacity}**${t.colon}${fmt(x.capacity_l, locale)} L`,
        color && `**${t.color}**${t.colon}${color[i]}`,
        x.material && `**${t.material}**${t.colon}${x.material}`,
        x.dimensions && `**${t.dims}**${t.colon}${x.dimensions}`,
        x.weight_g && `**${t.weight}**${t.colon}${x.weight_g >= 1000 ? `${fmt(x.weight_g / 1000, locale)} kg` : `${x.weight_g} g`}`,
        x.model_number && `**${t.model}**${t.colon}${x.model_number}`,
      ].filter(Boolean);
      const description = [
        t.intro(p.brand, cat ?? '', cond),
        t.order,
        ...(keys.length ? [`### ${t.keys}`, keys.map((k) => `- ${k}`).join('\n')] : []),
        t.specs,
        t.photos,
      ].join('\n\n');
      const shortDescription = [p.brand, cat, cond].filter(Boolean).join(' · ');
      await db.query(`update product_translations set description=$1, "shortDescription"=$2 where "productId"=$3 and locale=$4`, [description, shortDescription, p.id, locale]);
    }
    // Texte de recherche : même règle que l'API (nom + marque + référence + SKU + catégories + description courte).
    const skus = (await db.query('select sku from product_variants where "productId"=$1', [p.id])).rows.map((r) => r.sku);
    const cats = (await db.query(`select t.name from categories c join category_translations t on t."categoryId" in (c.id, c."parentId") where c.code=$1`, [p.cat])).rows.map((r) => r.name);
    for (const t of (await db.query('select locale, name, "shortDescription" from product_translations where "productId"=$1', [p.id])).rows) {
      await db.query('update product_translations set "searchText"=$1 where "productId"=$2 and locale=$3', [norm([t.name, p.brand, p.reference, ...skus, ...cats, t.shortDescription ?? ''].join(' ')), p.id, t.locale]);
    }
    await db.query('commit');
    done++;
  } catch (e) {
    await db.query('rollback');
    console.error(`${p.reference} : ${e.message}`);
  }
}
console.log(`Produits enrichis : ${done}/${products.length}${missing ? ` (fiche introuvable : ${missing})` : ''}`);
await db.end();
