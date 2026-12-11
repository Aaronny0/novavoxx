// Importe l'archive « boutique_locale » (data.js + img/) dans la boutique LOCALE.
//   node --env-file=.env scripts/import-boutique.mjs <dossier boutique_locale> --dry-run   (classement seulement)
//   node --env-file=.env scripts/import-boutique.mjs <dossier boutique_locale>             (import ; reprend où il s'est arrêté)
//
// Références MXS-<id Shopify>, comme scripts/sync-maxesport.mjs : un produit déjà présent est sauté.
// Photos copiées dans apps/storefront/public/catalog/boutique/ (non versionnées).
// Disponible à la source → « sur commande » ; en rupture à la source → « rupture de stock ».
// Données de test local uniquement : textes repris de la source (français aussi en version es), à ne pas mettre en ligne.
// Les prix barrés de la source ne sont pas repris.
import { readFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = resolve(process.argv[2] ?? '');
const PHOTOS = join(ROOT, 'apps', 'storefront', 'public', 'catalog', 'boutique');
const DRY = process.argv.includes('--dry-run');

const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slug = (s) => norm(s).replace(/ /g, '-');

const products = JSON.parse(readFileSync(join(SRC, 'data.js'), 'utf8').trim().replace(/^window\.PRODUCTS=/, '').replace(/;$/, ''));

// ── Classement par titre (la source ne fournit pas de catégorie) ─────────────
// Les règles sont testées dans l'ordre ; la première qui correspond gagne. Titres normalisés (minuscules, sans accents).
const RULES = [
  ['merchandise', /\b(maillot|t shirt|tee shirt|tshirt|hoodie|sweat\w*|crewneck|veste|jacket|jogging|pantalon|polo|casquette|bonnet|chaussettes?|training top|jersey|short|doudoune|pull|sac a dos|backpack|mug|gourde|shaker|g fuel|poster|figurine|echarpe|porte cles|lanyard|bob|snapback|tote bag|peluche|drapeau|bracelet)\b/],
  ['desktops', /\b(rtx|gtx|rx) ?\d{4}.*\b(ryzen|intel|core i\d)\b|\b(ryzen \d|core i\d)\b.*\b(rtx|gtx|rx) ?\d{4}|\bpc gamer\b/],
  ['monitor-arms', /\b(bras|support|arm)\b.*\b(ecran|moniteur|monitor)s?\b|\bmonitor (arm|mount|stand)\b/],
  ['gaming-desks', /\b(bureau|desk)\b(?!.*\b(mat|pad|tapis|support)\b)|\barozzi arena\b/],
  ['monitors', /\b(ecran|moniteur|monitor)\b|\d{2}(\.\d)? ?(pouces )?.*\b\d{3} ?hz\b.*\b(ips|va|oled|tn)\b|\b(ips|va|oled|tn)\b.*\b\d{3} ?hz\b|\b(qhd|fhd|uwqhd|dqhd|wqhd)\b/],
  ['streaming', /\b(streamplify (cam|mic|mount|glow|light|screen|arm)|webcam|stream ?deck)\b/],
  ['keyboard-accessories', /\b(pack de switch\w*|switch(es|s)? (magnetique|mecanique|lineaire|tactile)\w*|\d+ ?pcs\b.*\bswitch\w*|switch\w*\b.*\b\d+ ?pcs)\b/],
  ['chair-accessories', /\b(coussins|coussin|lumbar|lombaire|roulettes|casters|accoudoirs?|armrests?|tapis de sol|floor mat|repose pieds?)\b/],
  ['headset-accessories', /\b(coussinets?|earpads?|ear pads?|eartips?|ear tips?|embouts|support casque|porte casque|headset (stand|holder|hanger)|cable (iem|casque|audio|jack)|dac|amplificateur|amp dac|adaptateur (jack|audio|usb c vers))\b/],
  ['streaming', /\b(micro(?! (v\d|pro|wireless|8k|4k))|microphone|mic|webcam|stream ?deck|streamplify|capture|fond vert|green screen|ring light|key light|boom arm|bras micro|pop filter|bonnette|shock mount|table de mixage|mixer)\b/],
  ['vr-headsets', /\b(vr|meta quest|oculus)\b/],
  ['mouse-accessories', /\b(patins?|skates?|grips?|grip tape|ptfe|teflon|glides?|feet|mouse (bungee|feet|skates)|bungee|cover sets?|extra cover|shell|coque souris|manchettes?|arm sleeve|sleeves?|gant|glove|powder|chalk|poudre|dongle.*(mouse|souris|8k|4k|aurora)|receiver)\b/],
  ['console-accessories', /\b(palettes?|support mural|wall mount|station de (charge|recharge)|chargeur|charging|kit .*charge\w*|thumb ?sticks?|stick caps?|capuchons? joystick|faceplate|facade|housse|etui|volant|pedalier|batterie|battery pack|support (manette|console|jeux|ps\d|xbox|switch)|controller (stand|holder))\b/],
  ['controllers', /\b(manette|controller|dualsense|dualshock|gamepad|joy ?con|fight ?stick|arcade stick|hitbox|leverless)\b|\b(draw my pad|oniverse (corion|starion|polaris|nebula))\b|\b(ps4|ps5|xbox)\b.*\bwireless\b|\bgamesir (g\d|t\d|nova|cyclone|kaleid|supernova|tarantula|super nova)/],
  ['keyboard-accessories', /\b(keycaps?|switches|switch (set|pack|kit)|\d+ switchs?|switchs?\b.*\b(lot|pack|pcs|x ?\d+)|stabili[sz]ers?|stabilisateurs?|wrist rest|repose poignets?|cable (spirale|coiled|usb|aviator)|coiled cable|keyboard (case|cable|bag)|plate|plaque|lube|lubrifiant|keycap puller|extracteur|barebone|pave numerique|numpad|knob|molette|foam|mousse)\b/],
  ['gaming-chairs', /\b(chaise|fauteuil|(?<!r6 )siege(?! x\b)|chair)\b|\b(dxracer|noblechairs|rekt gg|rekt team|arozzi (vernazza|torretta|mugello|monza|inizio|enzo|avanti|forte|milano|verona|primo|vallone|mezzo|gioco|vernasca)|aerocool (ac|crown|duke|royal|guardian))\w*/],
  ['keyboards', /\b(clavier|keyboard|ansi|iso (fr|us|uk|de|es)|azerty|qwerty|rapid trigger keyboard|60he|80he|wooting|keypad)\b|\b(mad|made|ace|atk|rs|x|k|q|v|m|gmmk)\d{2} ?(he|pro|max|v\d)\b.*\b(magnetic|tkl)\b|\btkl\b/],
  ['headphones', /\b(casque|headset|headphones?|ecouteurs?|iem|in ear|earbuds|arctis|blackshark|kraken|cloud (ii|iii|alpha|stinger)|moondrop|truthear|7hz|kz|simgot)\b/],
  ['speakers', /\b(enceintes?|speakers?|soundbar|barre de son)\b/],
  ['mousepads', /\b(tapis|glasspad|cloth|mouse ?pad|pad|deskmat|desk mat|cerapad|glass|verre|xsoft|xxl|xlsq|control|speed|aqua control|artisan|raiden|hayate|zero fx|shidenkai|key ?83|hien|otsu|type 99|paraglide|paracontrol|es (neptune|tiger|saturn)|superglide|skypad)\b/],
  ['components', /\b(boitier|ventirad|watercooling|ventilateurs?|alimentation|carte graphique|carte mere|ssd|ddr[45]|processeur|pate thermique)\b/],
  ['mice', /\b(souris|mouse|wireless|8k|4k|viper|deathadder|superlight|g ?pro|model [od]|xlite|x2|maya|thorn|atlantis|beast|dragonfly|viperfly|pulsar|lamzu|wlmouse|darmoshark|pwnage|stormbreaker|op1|xm2|g502|g305|g309|rival|aerox|basilisk|cobra|orochi|naga)\b/],
];

// Gammes dont le titre ne dit pas ce qu'est le produit (ou le dit de travers) : testées avant les règles générales.
const EXCEPTIONS = [
  ['merchandise', /\b(masque|trucker|pin s|pop socket|back pack|sac|bouteille|tumbler|jog pants|pro shorts|hydratation|kumite energy|1337 pharma)\b/],
  ['streaming', /\b(razer seiren|fifine (bm|ampligame (a|d)|amplitank)|beacn|avermedia|elgato)/],
  ['headphones', /\b(fifine ampligame h|razer hammerhead|sony pulse)/],
  ['keyboard-accessories', /\b(xtrfy cadre|xtrfy switch|switch opener|carpio|caps multicaps)\b/],
  ['console-accessories', /\b(strike pack|cronus|kontrolfreek|mg x .*holder|dual charge\w*|oniverse station)\b/],
  ['controllers', /\b(nacon (pro compact|gc \d)|victrix|stratus)/],
  ['mouse-accessories', /\b(ghostglides|truegrip|strikeskates|orbital works coque)\b/],
  ['mousepads', /\b(masterpiece|glsswrks|tenta x|zowie [gh] |razer (atlas|gigantus)|asus rog moonstone|la onda|steelseries qck|kurosun|kanami|higround)/],
  ['mice', /\b(vxe x3|zowie (ec|fk|za|s[12])\b|logitech pro x$)/],
  ['gaming-chairs', /\b(aerocool admiral|cougar (armor|defensor))/],
];

// Marques dont presque tout le catalogue relève d'un même rayon, pour les titres qui ne disent pas ce qu'est le produit.
const BRAND_DEFAULT = {
  corepad: 'mouse-accessories', 'x raypad': 'mousepads', artisan: 'mousepads', levlup: 'mousepads', esptiger: 'mousepads', 'x zero': 'mousepads',
  'tj exclusives': 'mousepads', superglide: 'mouse-accessories', wraith: 'mouse-accessories', phantum: 'mousepads', freefall: 'mousepads',
  'draw my pad': 'controllers', noblechairs: 'gaming-chairs', rekt: 'gaming-chairs', arozzi: 'gaming-chairs', vitality: 'merchandise', fnatic: 'merchandise',
  'g fuel': 'merchandise', 'karmine corp': 'merchandise', keychron: 'keyboards', akko: 'keyboards', monsgeek: 'keyboards', mchose: 'keyboards',
  wlmouse: 'mice', pulsar: 'mice', lamzu: 'mice', darmoshark: 'mice', pwnage: 'mice', 'atk gaming gear': 'mice', 'endgame gear': 'mice', 'horus x': 'headphones',
};
const FALLBACK = 'peripherals';

const categoryOf = (p) => {
  const title = norm(p.t);
  const brand = norm(p.b);
  if (brand === 'gunnar') return 'peripherals'; // lunettes anti-lumière bleue : pas de rayon dédié
  if (/\b(r6 siege)\b/.test(title) && /\b(xl|xxl|aqua control|pad)\b/.test(title)) return 'mousepads';
  // Les patins et grips sont nommés d'après la souris qu'ils équipent : on les isole avant tout.
  if (/\b(patins?|skates?|grips? (tape)?|grip tape|teflon|ptfe)\b/.test(title) || brand === 'corepad') return 'mouse-accessories';
  for (const [code, re] of EXCEPTIONS) if (re.test(title)) return code;
  for (const [code, re] of RULES) if (re.test(title)) return code;
  return BRAND_DEFAULT[brand] ?? FALLBACK;
};

// ── Texte ────────────────────────────────────────────────────────────────────
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', hellip: '…', ndash: '–', mdash: '—', eacute: 'é', egrave: 'è', agrave: 'à', ecirc: 'ê', ccedil: 'ç', times: '×', deg: '°', laquo: '«', raquo: '»' };
const toMarkdown = (html) => String(html)
  .replace(/\s+/g, ' ')
  .replace(/<li[^>]*>/gi, '\n- ').replace(/<\/(ul|ol)>/gi, '\n\n').replace(/<br[^>]*>/gi, '\n').replace(/<\/(p|div|h\d)>/gi, '\n\n')
  .replace(/<[^>]*>/g, '')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&([a-z]+);/gi, (m, e) => ENTITIES[e] ?? m)
  .split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim()).join('\n')
  .replace(/\n{3,}/g, '\n\n').replace(/^(- .*)\n\n(?=- )/gm, '$1\n').trim();

const SIZE = /^(\d?X*[SL]|M|XXL|[SML]\/[ML]|XL\/XXL|XS\/S|\d{1,2}YO)$/i;

const rows = products.map((p) => ({ p, ref: `MXS-${p.id}`, cat: categoryOf(p) }));

if (process.argv.includes('--list')) {
  const want = process.argv[process.argv.indexOf('--list') + 1];
  console.log(rows.filter((r) => r.cat === want).map((r) => r.p.t).join('\n'));
  process.exit(0);
}

if (DRY) {
  const by = {};
  for (const r of rows) (by[r.cat] ??= []).push(r.p.t);
  for (const [cat, list] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) {
    const step = Math.max(1, Math.floor(list.length / 12));
    console.log(`\n## ${cat} (${list.length})\n  ${list.filter((_, i) => i % step === 0).slice(0, 12).join('\n  ')}`);
  }
  process.exit(0);
}

// ── Base ─────────────────────────────────────────────────────────────────────
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? '')) throw new Error('Import réservé à une base locale.');
const db = new pg.Client(process.env.DATABASE_URL);
await db.connect();
const q = async (sql, args) => (await db.query(sql, args)).rows;

const categories = new Map((await q(`
  select c.code, c.id, f.name fr, e.name es from categories c
  join category_translations f on f."categoryId" = c.id and f.locale = 'fr'
  join category_translations e on e."categoryId" = c.id and e.locale = 'es'`)).map((r) => [r.code, r]));
const missing = [...new Set(rows.map((r) => r.cat))].filter((c) => !categories.has(c));
if (missing.length) throw new Error(`Rayons introuvables : ${missing.join(', ')}`);

const existing = new Set((await q(`select reference from products where reference like 'MXS-%'`)).map((r) => r.reference));
const todo = rows.filter((r) => !existing.has(r.ref));
console.log(`À importer : ${todo.length} (déjà présents : ${rows.length - todo.length})`);

const brandIds = new Map((await q('select slug, id from brands')).map((r) => [r.slug, r.id]));
const brandId = async (name) => {
  const s = slug(name);
  if (!s) return null;
  if (!brandIds.has(s)) {
    const id = randomUUID();
    await db.query('insert into brands (id, name, slug) values ($1,$2,$3)', [id, name.trim(), s]);
    brandIds.set(s, id);
  }
  return brandIds.get(s);
};

// Axes de variantes : « size » pour les tailles, « version » pour le reste (switchs, capteurs…).
const attribute = async (code, fr, es) => {
  let id = (await q('select id from attributes where code = $1', [code]))[0]?.id;
  if (!id) {
    id = randomUUID();
    await db.query(`insert into attributes (id, code, "dataType", "isFilterable", "isComparable", "isVariantAxis", position) values ($1,$2,'OPTION',false,false,true,75)`, [id, code]);
    await db.query(`insert into attribute_translations ("attributeId", locale, name) values ($1,'fr',$2),($1,'es',$3)`, [id, fr, es]);
  }
  return id;
};
const sizeAttr = await attribute('size', 'Taille', 'Talla');
const versionAttr = await attribute('version', 'Version', 'Versión');
const options = new Map((await q('select id, "attributeId", code from attribute_options')).map((r) => [`${r.attributeId}:${r.code}`, r.id]));
const option = async (attrId, label) => {
  const code = slug(label.replace(/\//g, ' sur ')) || 'standard';
  const key = `${attrId}:${code}`;
  if (!options.has(key)) {
    const id = randomUUID();
    await db.query('insert into attribute_options (id, "attributeId", code, position) values ($1,$2,$3,(select count(*) + 1 from attribute_options where "attributeId" = $2))', [id, attrId, code]);
    await db.query(`insert into attribute_option_translations ("optionId", locale, label) values ($1,'fr',$2),($1,'es',$2)`, [id, label]);
    options.set(key, id);
  }
  return options.get(key);
};

mkdirSync(PHOTOS, { recursive: true });

async function insert({ p, ref, cat }) {
  const category = categories.get(cat);
  const id = randomUUID();
  const sku = `NV-MXS-${p.id}`;
  const urls = [];
  for (let i = 0; i < p.im; i++) {
    const name = `${p.id}_${i}.jpg`;
    const from = join(SRC, 'img', name);
    if (!existsSync(from)) continue;
    if (!existsSync(join(PHOTOS, name))) copyFileSync(from, join(PHOTOS, name));
    urls.push(`/catalog/boutique/${name}`);
  }
  if (!urls.length) throw new Error('aucune photo');

  const variants = p.v.length > 1 ? p.v.map(([label, price, ok]) => ({ label: String(label), price, ok })) : [{ label: null, price: p.p, ok: p.a }];
  const axis = variants.every((v) => v.label && SIZE.test(v.label)) ? sizeAttr : versionAttr;
  const anyOk = variants.some((v) => v.ok);
  const brand = norm(p.b) === 'nobrand' ? null : await brandId(p.b);

  await db.query('begin');
  try {
    await db.query(`insert into products (id, "categoryId", "brandId", reference, status, "fulfillmentMode", "publishedAt", "updatedAt")
      values ($1,$2,$3,$4,'PUBLISHED',$5,now(),now())`, [id, category.id, brand, ref, anyOk ? 'DROPSHIP' : 'STOCKED']);
    const description = toMarkdown(p.d);
    for (const locale of ['fr', 'es']) {
      const short = [brand ? p.b : null, category[locale]].filter(Boolean).join(' · ');
      const search = norm([p.t, brand ? p.b : null, ref, sku, category[locale], short].filter(Boolean).join(' '));
      await db.query(`insert into product_translations ("productId", locale, slug, name, "shortDescription", description, "searchText") values ($1,$2,$3,$4,$5,$6,$7)`,
        [id, locale, `${slug(p.t).slice(0, 80).replace(/-+$/, '')}-${p.id}`, p.t, short, description || null, search]);
    }
    const seen = new Set();
    for (const v of variants) {
      // Deux variantes de même libellé à la source ne seraient pas distinguables : on garde la première.
      if (v.label && seen.has(slug(v.label.replace(/\//g, ' sur ')))) continue;
      if (v.label) seen.add(slug(v.label.replace(/\//g, ' sur ')));
      const variantId = randomUUID();
      const position = Math.max(0, seen.size - 1);
      await db.query(`insert into product_variants (id, "productId", sku, "priceAmount", position, "isDefault", "fulfillmentMode", "updatedAt") values ($1,$2,$3,$4,$5,$6,$7,now())`,
        [variantId, id, v.label ? `${sku}-${position + 1}` : sku, Math.round(v.price * 100), position, position === 0, v.ok ? 'DROPSHIP' : 'STOCKED']);
      await db.query(`insert into inventories ("variantId", "updatedAt") values ($1, now())`, [variantId]);
      if (v.label) await db.query('insert into attribute_values (id, "attributeId", "variantId", "optionId") values ($1,$2,$3,$4)', [randomUUID(), axis, variantId, await option(axis, v.label)]);
    }
    for (const [position, url] of urls.entries()) await db.query('insert into product_images (id, "productId", url, position) values ($1,$2,$3,$4)', [randomUUID(), id, url, position]);
    await db.query('commit');
  } catch (e) {
    await db.query('rollback');
    options.clear();
    for (const r of await q('select id, "attributeId", code from attribute_options')) options.set(`${r.attributeId}:${r.code}`, r.id);
    throw e;
  }
}

let ok = 0;
const failures = {};
for (const r of todo) {
  try {
    await insert(r);
    if (++ok % 500 === 0) console.log(`${ok}/${todo.length}`);
  } catch (e) {
    const why = e.message.slice(0, 120);
    failures[why] = (failures[why] ?? 0) + 1;
  }
}
console.log(`Importés : ${ok}/${todo.length}`, Object.keys(failures).length ? failures : '');
await db.end();
