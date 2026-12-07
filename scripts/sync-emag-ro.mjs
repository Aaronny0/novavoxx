// Importe les fiches collectées sur eMAG.ro (scripts/collect-emag-ro.mjs) dans la boutique NOVAVOX (dev local).
//
//   node --env-file=.env scripts/sync-emag-ro.mjs            → importe, enrichit et publie les nouvelles fiches
//   node --env-file=.env scripts/sync-emag-ro.mjs --dry-run  → montre ce qui serait importé
//
// Incrémental : seules les fiches `statut=ok`, en stock, classées dans une catégorie NOVAVOX et absentes du
// catalogue (référence EMG-<id eMAG>) sont importées. Même circuit que les autres imports : back-office
// (prévisualisation → brouillon), puis fiche technique et textes, puis contrôle de publication.
//
// Choix :
//  - prix : prix eMAG en RON converti en euros au taux BCE relevé le jour de la collecte (colonne taux_eur) ;
//  - photos copiées dans apps/storefront/public/catalog/emag/ et servies par la boutique ;
//  - nom : titre eMAG sans le type de produit roumain qui précède la marque (« Telefon mobil Apple iPhone… »
//    → « Apple iPhone… ») ; descriptions fr / es rédigées par NOVAVOX à partir de la fiche technique
//    (les textes marketing, avis et questions d'eMAG ne sont pas repris) ;
//  - mode DROPSHIP : pas de stock local, disponibilité « sur commande ».
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { parse } from 'csv-parse/sync';
import pg from 'pg';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'emag-ro-collecte');
const PUBLIC_DIR = join(ROOT, 'apps', 'storefront', 'public', 'catalog', 'emag');
const OUT_CSV = join(SRC, 'import_novavox_emag.csv');
const API = process.env.SYNC_API_URL ?? 'http://localhost:4000/api/v1';
const DRY = process.argv.includes('--dry-run');

const json = (s) => { try { return JSON.parse(s || '[]'); } catch { return []; } };
const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const slug = (s) => norm(s).replace(/ /g, '-');
const num = (s) => Number(String(s).replace(',', '.'));
const fmt = (n, locale) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n);
const pick = (specs, re) => specs.find((c) => re.test(c.libelle))?.valeur?.trim() || null;

// ── Traductions de valeurs roumaines ─────────────────────────────────────────
const COLORS = {
  negru: ['Noir', 'Negro'], alb: ['Blanc', 'Blanco'], albastru: ['Bleu', 'Azul'], 'albastru inchis': ['Bleu foncé', 'Azul oscuro'],
  'albastru deschis': ['Bleu clair', 'Azul claro'], 'albastru teal': ['Bleu canard', 'Azul petróleo'], rosu: ['Rouge', 'Rojo'], verde: ['Vert', 'Verde'],
  gri: ['Gris', 'Gris'], argintiu: ['Argent', 'Plata'], auriu: ['Doré', 'Dorado'], roz: ['Rose', 'Rosa'], mov: ['Violet', 'Morado'], violet: ['Violet', 'Violeta'],
  lavanda: ['Lavande', 'Lavanda'], galben: ['Jaune', 'Amarillo'], portocaliu: ['Orange', 'Naranja'], bej: ['Beige', 'Beige'], maro: ['Marron', 'Marrón'],
  visiniu: ['Bordeaux', 'Burdeos'], turcoaz: ['Turquoise', 'Turquesa'], crem: ['Crème', 'Crema'], ultramarine: ['Outremer', 'Ultramar'],
};
const OS = { ios: 'iOS', android: 'Android' };

// ── Faits extraits de la fiche technique eMAG ────────────────────────────────
function facts(f) {
  const specs = json(f.caracteristiques);
  const x = { brand: f.marque.trim(), model_number: f.mpn.trim() || null };
  const screen = /([\d.,]+)\s*(?:inch|")/i.exec(pick(specs, /^(Dimensiune|Diagonala) ecran/i) ?? '');
  if (screen && num(screen[1]) > 1 && num(screen[1]) < 100) x.screen_size = num(screen[1]);
  const ram = /([\d.,]+)\s*(GB|MB)/i.exec(pick(specs, /^Memorie RAM$/i) ?? '');
  if (ram) x.ram = ram[2].toUpperCase() === 'MB' ? num(ram[1]) / 1024 : num(ram[1]);
  const sto = /([\d.,]+)\s*(TB|GB)/i.exec(pick(specs, /^(Memorie interna|Capacitate stocare)/i) ?? '');
  if (sto) x.storage = `${sto[1].replace('.', ',')} ${sto[2].toUpperCase() === 'TB' ? 'To' : 'Go'}`;
  x.processor = pick(specs, /^Model procesor$/i);
  const color = pick(specs, /^Culoare$/i);
  if (color) x.color = COLORS[norm(color)] ?? [color, color];
  x.dimensions = pick(specs, /^Dimensiuni$/i);
  const w = /([\d.,]+)\s*(kg|g)\b/i.exec(pick(specs, /^Greutate$/i) ?? '');
  if (w) { const g = num(w[1]) * (w[2].toLowerCase() === 'kg' ? 1000 : 1); if (g > 0 && g < 500000) x.weight_g = Math.round(g); }
  const os = pick(specs, /^Sistem de operare$/i);
  const osVersion = pick(specs, /^Versiune sistem operare$/i);
  if (os) x.os = osVersion && osVersion.toLowerCase().startsWith(os.toLowerCase()) ? osVersion : OS[norm(os)] ?? os;
  x.network = pick(specs, /^Tehnologie$/i);
  x.condition = /New/i.test(f.etat) || !f.etat ? ['Neuf', 'Nuevo'] : ['Reconditionné', 'Reacondicionado'];
  return x;
}
const nameOf = (f) => {
  const t = f.titre.replace(/\s+/g, ' ').trim();
  const i = f.marque ? t.toLowerCase().indexOf(f.marque.toLowerCase()) : -1;
  return (i > 0 ? t.slice(i) : t).replace(/^,\s*/, '').slice(0, 200);
};

// ── Fiches et base ───────────────────────────────────────────────────────────
const fiches = parse(readFileSync(join(SRC, 'fiches.csv'), 'utf8'), { columns: true, delimiter: ';', bom: true, skip_empty_lines: true });
const db = new pg.Client(process.env.DATABASE_URL);
await db.connect();
const catIds = new Map((await db.query('select id, code from categories')).rows.map((r) => [r.code, r.id]));
const existing = new Set((await db.query(`select reference from products where reference like 'EMG-%'`)).rows.map((r) => r.reference));

const skipped = { deja: 0, statut: 0, hors_categories: 0, indisponible: 0, sans_prix: 0, sans_image: 0 };
const rows = [];
for (const f of fiches) {
  const ref = `EMG-${f.id}`;
  if (existing.has(ref)) { skipped.deja++; continue; }
  if (f.statut !== 'ok') { skipped.statut++; continue; }
  if (!catIds.has(f.categorie)) { skipped.hors_categories++; continue; }
  if (!/InStock|LimitedAvailability/i.test(f.disponibilite)) { skipped.indisponible++; continue; }
  const ron = num(f.prix); const rate = num(f.taux_eur);
  if (!(ron > 0) || !(rate > 0) || f.devise !== 'RON') { skipped.sans_prix++; continue; }
  const images = json(f.images_locales).map((p) => join(SRC, p)).filter((p) => existsSync(p));
  if (!images.length) { skipped.sans_image++; continue; }
  const x = facts(f);
  rows.push({ f, ref, x, name: nameOf(f), price: Math.round((ron / rate) * 100) / 100, images, urls: images.map((p) => `/catalog/emag/${basename(p)}`) });
}
console.log(`Fiches lues : ${fiches.length} · à importer : ${rows.length} · ignorées :`, skipped);
for (const r of rows) console.log(`  ${r.ref}  ${r.price.toFixed(2).padStart(8)} €  (${r.f.prix} RON)  ${r.name}`);
if (DRY || !rows.length) { await db.end(); process.exit(0); }

// ── Photos ──────────────────────────────────────────────────────────────────
mkdirSync(PUBLIC_DIR, { recursive: true });
for (const r of rows) for (const p of r.images) if (!existsSync(join(PUBLIC_DIR, basename(p)))) copyFileSync(p, join(PUBLIC_DIR, basename(p)));

// ── CSV d'import et import via le back-office ───────────────────────────────
const esc = (v) => { const s = String(v ?? ''); return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const header = ['reference', 'sku', 'category_code', 'name_fr', 'name_es', 'brand', 'price', 'short_description_fr', 'short_description_es', 'description_fr', 'description_es', 'image_urls', 'supplier_reference', 'mode'];
const lines = [header.join(';'), ...rows.map((r) => [r.ref, `NV-EMG-${r.f.id}`, r.f.categorie, r.name, r.name, r.x.brand, r.price.toFixed(2), r.x.brand, r.x.brand, '-', '-', r.urls.join('|'), r.f.id, 'DROPSHIP'].map(esc).join(';'))];
writeFileSync(OUT_CSV, '﻿' + lines.join('\n'), 'utf8');

const creds = readFileSync(join(ROOT, '.seed-credentials.local'), 'utf8');
let cookie = '';
const call = async (path, opts = {}) => {
  const res = await fetch(API + path, { ...opts, headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', cookie } });
  const set = res.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw Object.assign(new Error(`${path} → ${res.status} ${text.slice(0, 300)}`), { body });
  return body;
};
await call('/auth/login', { method: 'POST', body: JSON.stringify({ email: /email:\s*(\S+)/.exec(creds)[1], password: /password:\s*(\S+)/.exec(creds)[1] }) });
// Second facteur du back-office : l'e-mail doit figurer dans ALLOWED_ADMIN_EMAILS ; le code est envoyé par e-mail
// (en local, transport « log » : il apparaît dans les journaux de l'API).
const access = await call('/auth/admin-access');
if (!access.allowed) throw new Error('Compte admin non autorisé : ajouter son e-mail à ALLOWED_ADMIN_EMAILS (.env) puis redémarrer l’API');
if (!access.verified) {
  await call('/auth/admin-code', { method: 'POST' });
  const { createInterface } = await import('node:readline/promises');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const code = (await rl.question('Code du back-office (e-mail, ou journaux de l’API en local) : ')).trim();
  rl.close();
  await call('/auth/admin-code/verify', { method: 'POST', body: JSON.stringify({ code }) });
}
const job = await call('/admin/imports', { method: 'POST', body: JSON.stringify({ fileName: basename(OUT_CSV), content: readFileSync(OUT_CSV, 'utf8'), delimiter: ';' }) });
console.log(`Import ${job.id} : ${job.validRows}/${job.totalRows} lignes valides`);
for (const r of job.rows.filter((x) => x.status !== 'VALID').slice(0, 10)) console.log(`  ligne ${r.rowNumber} ${r.status} : ${(r.errors ?? []).join(', ')}`);
if (job.validRows > 0) console.log(`Créés en brouillon : ${(await call(`/admin/imports/${job.id}/commit`, { method: 'POST' })).importedRows}`);

// ── Fiche technique, textes fr / es, poids ───────────────────────────────────
const attrId = new Map((await db.query('select id, code from attributes')).rows.map((r) => [r.code, r.id]));
for (const [code, fr, es, position] of [['condition', 'État', 'Estado', 50], ['manufacturer', 'Fabricant', 'Fabricante', 51], ['model_number', 'Référence fabricant', 'Referencia del fabricante', 52], ['dimensions', 'Dimensions du produit', 'Dimensiones del producto', 70], ['operating_system', 'Système d’exploitation', 'Sistema operativo', 53]]) {
  if (attrId.has(code)) continue;
  const id = randomUUID();
  await db.query(`insert into attributes (id, code, "dataType", unit, "isFilterable", "isComparable", "isVariantAxis", position) values ($1,$2,'TEXT',null,false,true,false,$3)`, [id, code, position]);
  await db.query(`insert into attribute_translations ("attributeId", locale, name) values ($1,'fr',$2),($1,'es',$3)`, [id, fr, es]);
  attrId.set(code, id);
}
const optionIds = new Map();
async function optionId(code, label) {
  const attributeId = attrId.get(code); const key = `${code}:${slug(label[0])}`;
  if (optionIds.has(key)) return optionIds.get(key);
  let id = (await db.query('select id from attribute_options where "attributeId"=$1 and code=$2', [attributeId, slug(label[0])])).rows[0]?.id;
  if (!id) {
    id = randomUUID();
    const pos = Number((await db.query('select count(*) from attribute_options where "attributeId"=$1', [attributeId])).rows[0].count) + 1;
    await db.query('insert into attribute_options (id, "attributeId", code, position) values ($1,$2,$3,$4)', [id, attributeId, slug(label[0]), pos]);
    await db.query(`insert into attribute_option_translations ("optionId", locale, label) values ($1,'fr',$2),($1,'es',$3)`, [id, label[0], label[1]]);
  }
  optionIds.set(key, id);
  return id;
}
const OWNED = ['condition', 'manufacturer', 'model_number', 'dimensions', 'operating_system', 'screen_size', 'ram', 'storage', 'processor', 'color', 'weight_kg'].map((c) => attrId.get(c)).filter(Boolean);
const T = {
  fr: { c: ' : ', screen: 'Écran', inch: 'pouces', cpu: 'Processeur', ram: 'Mémoire vive', storage: 'Stockage', os: 'Système', net: 'Réseau', color: 'Couleur', dims: 'Dimensions', weight: 'Poids', model: 'Référence', keys: 'Points clés',
    intro: (b, cat, s) => `${s === 'Neuf' ? 'Article neuf' : 'Article reconditionné'}${b ? ` de la marque ${b}` : ''}, proposé dans notre rayon « ${cat} ».`,
    order: 'Disponible sur commande : le délai de livraison est indiqué au moment de l’achat.', specs: 'La fiche technique complète figure dans la rubrique « Caractéristiques ».', photos: '*Photos non contractuelles.*' },
  es: { c: ': ', screen: 'Pantalla', inch: 'pulgadas', cpu: 'Procesador', ram: 'Memoria RAM', storage: 'Almacenamiento', os: 'Sistema', net: 'Red', color: 'Color', dims: 'Dimensiones', weight: 'Peso', model: 'Referencia', keys: 'Puntos clave',
    intro: (b, cat, s) => `${s === 'Nuevo' ? 'Artículo nuevo' : 'Artículo reacondicionado'}${b ? ` de la marca ${b}` : ''}, disponible en nuestra sección «${cat}».`,
    order: 'Disponible bajo pedido: el plazo de entrega se indica en el momento de la compra.', specs: 'La ficha técnica completa figura en la sección «Características».', photos: '*Fotos no contractuales.*' },
};
const products = new Map((await db.query(`
  select p.id, p.reference, b.name brand, c.code cat,
         (select name from category_translations where "categoryId"=c.id and locale='fr') cat_fr,
         (select name from category_translations where "categoryId"=c.id and locale='es') cat_es
  from products p join categories c on c.id=p."categoryId" left join brands b on b.id=p."brandId"
  where p.reference like 'EMG-%' and p.status <> 'ARCHIVED'`)).rows.map((p) => [p.reference, p]));

let enriched = 0;
for (const r of rows) {
  const p = products.get(r.ref); if (!p) continue;
  const { x } = r;
  await db.query('begin');
  try {
    await db.query(`delete from attribute_values where "productId"=$1 and "attributeId" = any($2)`, [p.id, OWNED]);
    const put = (code, v) => attrId.has(code) && db.query(`insert into attribute_values (id, "attributeId", "productId", "optionId", "valueText", "valueNumber", "valueI18n") values ($1,$2,$3,$4,$5,$6,$7)`,
      [randomUUID(), attrId.get(code), p.id, v.option ?? null, v.text ?? null, v.number ?? null, v.i18n ? JSON.stringify(v.i18n) : null]);
    await put('condition', { i18n: { fr: x.condition[0], es: x.condition[1] } });
    if (x.brand) await put('manufacturer', { text: x.brand });
    if (x.model_number) await put('model_number', { text: x.model_number });
    if (x.os) await put('operating_system', { text: x.os });
    if (x.screen_size) await put('screen_size', { number: x.screen_size });
    if (x.ram) await put('ram', { number: x.ram });
    if (x.storage) await put('storage', { option: await optionId('storage', [x.storage, x.storage.replace(' Go', ' GB').replace(' To', ' TB')]) });
    if (x.processor) await put('processor', { option: await optionId('processor', [x.processor, x.processor]) });
    if (x.color) await put('color', { option: await optionId('color', x.color) });
    if (x.weight_g) await put('weight_kg', { number: Math.round(x.weight_g / 10) / 100 });
    if (x.dimensions) await put('dimensions', { text: x.dimensions });
    if (x.weight_g) await db.query('update product_variants set "weightGrams"=$1 where "productId"=$2', [x.weight_g, p.id]);
    for (const [locale, i, cat, cond] of [['fr', 0, p.cat_fr, x.condition[0]], ['es', 1, p.cat_es, x.condition[1]]]) {
      const t = T[locale]; const gb = (s) => (locale === 'fr' ? s : s.replace(' Go', ' GB').replace(' To', ' TB'));
      const keys = [
        x.screen_size && `**${t.screen}**${t.c}${fmt(x.screen_size, locale)} ${t.inch}`,
        x.processor && `**${t.cpu}**${t.c}${x.processor}`,
        x.ram && `**${t.ram}**${t.c}${fmt(x.ram, locale)} ${gb('Go')}`,
        x.storage && `**${t.storage}**${t.c}${gb(x.storage)}`,
        x.os && `**${t.os}**${t.c}${x.os}`,
        x.network && `**${t.net}**${t.c}${x.network}`,
        x.color && `**${t.color}**${t.c}${x.color[i]}`,
        x.dimensions && `**${t.dims}**${t.c}${x.dimensions}`,
        x.weight_g && `**${t.weight}**${t.c}${x.weight_g >= 1000 ? `${fmt(x.weight_g / 1000, locale)} kg` : `${x.weight_g} g`}`,
        x.model_number && `**${t.model}**${t.c}${x.model_number}`,
      ].filter(Boolean);
      const description = [t.intro(p.brand, cat ?? '', cond), t.order, ...(keys.length ? [`### ${t.keys}`, keys.map((k) => `- ${k}`).join('\n')] : []), t.specs, t.photos].join('\n\n');
      await db.query(`update product_translations set description=$1, "shortDescription"=$2 where "productId"=$3 and locale=$4`, [description, [p.brand, cat, cond].filter(Boolean).join(' · '), p.id, locale]);
    }
    // Texte de recherche : même règle que l'API (nom + marque + référence + SKU + catégories + description courte).
    const skus = (await db.query('select sku from product_variants where "productId"=$1', [p.id])).rows.map((s) => s.sku);
    const cats = (await db.query(`select t.name from categories c join category_translations t on t."categoryId" in (c.id, c."parentId") where c.code=$1`, [p.cat])).rows.map((c) => c.name);
    for (const t of (await db.query('select locale, name, "shortDescription" from product_translations where "productId"=$1', [p.id])).rows) {
      await db.query('update product_translations set "searchText"=$1 where "productId"=$2 and locale=$3', [norm([t.name, p.brand, p.reference, ...skus, ...cats, t.shortDescription ?? ''].join(' ')), p.id, t.locale]);
    }
    await db.query('commit');
    enriched++;
  } catch (e) { await db.query('rollback'); console.error(`${r.ref} : ${e.message}`); }
}
console.log(`Enrichis : ${enriched}/${rows.length}`);

// ── Publication ──────────────────────────────────────────────────────────────
const drafts = (await db.query(`select id from products where reference like 'EMG-%' and status='DRAFT'`)).rows;
let published = 0; const why = {};
for (const { id } of drafts) {
  try { await call(`/admin/products/${id}/publish`, { method: 'POST' }); published++; }
  catch (e) { for (const i of e.body?.error?.details ?? e.body?.details ?? [e.message.slice(0, 120)]) why[typeof i === 'string' ? i : JSON.stringify(i)] = (why[typeof i === 'string' ? i : JSON.stringify(i)] ?? 0) + 1; }
}
console.log(`Publiés : ${published}/${drafts.length}`, Object.keys(why).length ? why : '');
await db.end();
