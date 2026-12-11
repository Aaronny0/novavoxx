// Socle commun des imports de collectes dans la boutique LOCALE.
// Chaque produit est créé en brouillon et rattaché à sa source (product_sources : fournisseur + URL d'origine).
// Relancer un import met à jour les mêmes fiches : aucun doublon, et le statut choisi dans le back-office est conservé.
import { randomUUID } from 'node:crypto';
import pg from 'pg';

const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Ouvre la base ; s'arrête si elle n'est pas locale. */
export async function openLocalDb({ readOnly = false } = {}) {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error('DATABASE_URL manquant (lancer avec --env-file=.env).');
  const url = new URL(raw);
  if (!LOCAL.has(url.hostname) || url.searchParams.has('host') || url.searchParams.has('hostaddr')) {
    throw new Error(`Import réservé à une base locale (hôte détecté : ${url.hostname}). Arrêt.`);
  }
  const db = new pg.Client(raw);
  await db.connect();
  const addr = (await db.query('select host(inet_server_addr()) a')).rows[0].a;
  if (addr && addr !== '::1' && !addr.startsWith('127.')) {
    await db.end();
    throw new Error(`Le serveur PostgreSQL n'est pas local (${addr}). Arrêt.`);
  }
  if (readOnly) await db.query('set default_transaction_read_only = on');
  console.log(`Base : ${url.pathname.slice(1)} sur ${url.hostname}:${url.port}${readOnly ? ' (lecture seule)' : ''}`);
  return db;
}

export const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const slug = (s) => norm(s).replace(/ /g, '-');
export const oneLine = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', ndash: '–', mdash: '—',
  eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', agrave: 'à', acirc: 'â', ugrave: 'ù', ucirc: 'û', ocirc: 'ô', icirc: 'î', iuml: 'ï', ccedil: 'ç',
  Eacute: 'É', Egrave: 'È', Agrave: 'À', oelig: 'œ', times: '×', deg: '°', laquo: '«', raquo: '»', reg: '®', trade: '™', copy: '©', euro: '€', bull: '•', middot: '·',
};
const decode = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&([a-z]+);/gi, (m, e) => ENTITIES[e] ?? ENTITIES[e.toLowerCase()] ?? m);

/**
 * HTML → Markdown de la boutique (qui n'interprète aucun HTML).
 * Seuls p, br, ul, li, strong et em sont conservés (b et i valent strong et em) ; toute autre balise est retirée, son texte gardé.
 */
export function htmlToMarkdown(html) {
  const mark = (s, tags, m) => s.replace(new RegExp(`<(${tags})(?:\\s[^>]*)?>([\\s\\S]*?)</\\1>`, 'gi'), (_, __, inner) => {
    const text = inner.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    if (!text.trim() || text.includes('*')) return inner;
    return `${/^\s/.test(text) ? ' ' : ''}${m}${text.trim()}${m}${/\s$/.test(text) ? ' ' : ''}`;
  });
  let s = String(html ?? '').replace(/<(script|style|nav|picture)[\s\S]*?<\/\1>/gi, ' ').replace(/\s+/g, ' ');
  // Un gras ou un italique à cheval sur un saut de ligne ne serait pas rendu : on ne marque que le texte d'un seul tenant.
  s = s.replace(/<(strong|b|em|i)(?:\s[^>]*)?>((?:(?!<\/\1>)[\s\S])*?<(?:br|p|li)\b[\s\S]*?)<\/\1>/gi, '$2');
  s = mark(mark(s, 'strong|b', '**'), 'em|i', '*');
  s = s
    .replace(/<li[^>]*>\s*(?:<p[^>]*>)?/gi, '\n- ')
    .replace(/<\/p>\s*<\/li>/gi, '')
    .replace(/<ul[^>]*>|<\/ul>|<ol[^>]*>|<\/ol>/gi, '\n\n')
    .replace(/<br[^>]*>/gi, '\n')
    .replace(/<\/?(p|div|section|article|h\d|table|tr|blockquote)\b[^>]*>/gi, '\n\n')
    .replace(/<\/?[a-z][^<>]*>/gi, '')
    // Balise tronquée par la source (jamais refermée).
    .replace(/<\/?[a-z][a-z0-9]*\s[^<>]*$/i, '');
  // Certaines sources contiennent des balises échappées (&lt;p&gt;) ou coupées : retirées après décodage.
  const lines = decode(s).replace(/<\/?(?:p|br|div|span|strong|em|ul|ol|li|a|h[1-6])\b(?:[^<>\n]*=\s*"[^"<>]*")*[^<>\n"]*\/?>?/gi, ' ').split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim());
  return lines.join('\n')
    .replace(/^(- .*)\n{2,}(?=- )/gm, '$1\n')
    // Une liste doit former un bloc à elle seule pour être rendue.
    .replace(/^(?!- )(.+)\n(?=- )/gm, '$1\n\n')
    .replace(/^(- .*)\n(?!- |\n)/gm, '$1\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Aides d'écriture, avec cache des identifiants. */
export async function openCatalog(db) {
  const q = async (sql, args) => (await db.query(sql, args)).rows;
  const categories = new Map((await q(`
    select c.code, c.id, f.name fr, e.name es from categories c
    join category_translations f on f."categoryId" = c.id and f.locale = 'fr'
    join category_translations e on e."categoryId" = c.id and e.locale = 'es'`)).map((r) => [r.code, r]));
  const brands = new Map((await q('select slug, id from brands')).map((r) => [r.slug, r.id]));
  const attributes = new Map((await q('select code, id from attributes')).map((r) => [r.code, r.id]));
  let options = null;

  /** Crée la catégorie et ses parents s'ils manquent. `tree` : code → { parent, fr, es }. */
  async function ensureCategory(code, tree) {
    if (categories.has(code)) return categories.get(code);
    const def = tree.get(code);
    if (!def) throw new Error(`Catégorie inconnue : ${code}`);
    const parent = await ensureCategory(def.parent, tree);
    const id = randomUUID();
    await db.query(`insert into categories (id, code, "parentId", position, status, "showOnHome", "updatedAt")
      values ($1,$2,$3,(select count(*) from categories where "parentId" = $3),'ACTIVE',false,now())`, [id, code, parent.id]);
    for (const locale of ['fr', 'es']) {
      const base = slug(def[locale]);
      let s = base;
      for (let n = 2; (await q('select 1 from category_translations where locale=$1 and slug=$2', [locale, s])).length; n++) s = `${base}-${n}`;
      await db.query('insert into category_translations ("categoryId", locale, slug, name) values ($1,$2,$3,$4)', [id, locale, s, def[locale]]);
    }
    const c = { code, id, fr: def.fr, es: def.es };
    categories.set(code, c);
    return c;
  }

  async function brandId(name) {
    const s = name && slug(name);
    if (!s) return null;
    if (!brands.has(s)) {
      const id = randomUUID();
      await db.query('insert into brands (id, name, slug) values ($1,$2,$3)', [id, oneLine(name), s]);
      brands.set(s, id);
    }
    return brands.get(s);
  }

  async function supplierId(name, website) {
    const found = (await q('select id from suppliers where name = $1', [name]))[0];
    if (found) return found.id;
    const id = randomUUID();
    await db.query(`insert into suppliers (id, name, website, "internalNotes", "updatedAt") values ($1,$2,$3,$4,now())`,
      [id, name, website, 'Source de collecte, usage local privé. Ne pas mettre en ligne sans autorisation.']);
    return id;
  }

  async function attributeId(code, type, fr, es) {
    if (!attributes.has(code)) {
      const id = randomUUID();
      await db.query(`insert into attributes (id, code, "dataType", "isFilterable", "isComparable", "isVariantAxis", position)
        values ($1,$2,$3,false,false,$4,(select coalesce(max(position),0)+1 from attributes))`, [id, code, type, code === 'version']);
      await db.query(`insert into attribute_translations ("attributeId", locale, name) values ($1,'fr',$2),($1,'es',$3)`, [id, fr, es]);
      attributes.set(code, id);
    }
    return attributes.get(code);
  }

  async function optionId(label) {
    const attr = await attributeId('version', 'OPTION', 'Version', 'Versión');
    options ??= new Map((await q('select code, id from attribute_options where "attributeId"=$1', [attr])).map((r) => [r.code, r.id]));
    const code = slug(label.replace(/\//g, ' sur ')) || 'standard';
    if (!options.has(code)) {
      const id = randomUUID();
      await db.query('insert into attribute_options (id, "attributeId", code, position) values ($1,$2,$3,(select count(*)+1 from attribute_options where "attributeId"=$2))', [id, attr, code]);
      await db.query(`insert into attribute_option_translations ("optionId", locale, label) values ($1,'fr',$2),($1,'es',$2)`, [id, label]);
      options.set(code, id);
    }
    return { attr, id: options.get(code) };
  }

  /**
   * Crée ou met à jour un produit.
   * item : { ref, category, tree, brand, name, description, short: {fr, es}, variants: [{ sku, label, price, source?, inStock? }],
   *          images: [url], supplier, sourceUrl, cost, availability, attributes: [{ code, type, fr, es, value }], keepPrice }
   * Une fiche publiée par un ancien import (sans source enregistrée) repasse en brouillon ; ensuite son statut n'est plus touché.
   */
  async function upsert(item) {
    // Références partagées d'abord (hors transaction), pour que les caches restent justes si le produit échoue.
    const category = await ensureCategory(item.category, item.tree);
    const brand = await brandId(item.brand);
    const supplier = item.supplier;
    const labels = new Set();
    const variants = [];
    for (const v of item.variants) {
      let label = v.label ? oneLine(v.label) : null;
      if (label) {
        const base = label;
        for (let n = 2; labels.has(slug(label)); n++) label = `${base} (${n})`;
        labels.add(slug(label));
      }
      variants.push({ ...v, label, option: label ? await optionId(label) : null });
    }
    const attrs = [];
    for (const a of item.attributes ?? []) attrs.push({ ...a, id: await attributeId(a.code, a.type, a.fr, a.es) });

    await db.query('begin');
    try {
      let product = (await q('select id from products where reference=$1', [item.ref]))[0];
      const created = !product;
      let adopted = false;
      if (created) {
        product = { id: randomUUID() };
        await db.query(`insert into products (id, "categoryId", "brandId", reference, status, "fulfillmentMode", "updatedAt")
          values ($1,$2,$3,$4,'DRAFT','DROPSHIP',now())`, [product.id, category.id, brand, item.ref]);
      } else {
        adopted = !(await q('select 1 from product_sources where "productId"=$1 and "supplierId"=$2', [product.id, supplier])).length;
        await db.query(`update products set "categoryId"=$2, "brandId"=$3, "updatedAt"=now()${adopted ? `, status='DRAFT', "publishedAt"=null` : ''} where id=$1`,
          [product.id, category.id, brand]);
      }
      const id = product.id;

      for (const locale of ['fr', 'es']) {
        const short = item.short?.[locale] ?? [item.brand, category[locale]].filter(Boolean).join(' · ');
        const search = norm([item.name, item.brand, item.ref, ...variants.map((v) => v.sku), category[locale], short].filter(Boolean).join(' '));
        await db.query(`insert into product_translations ("productId", locale, slug, name, "shortDescription", description, "searchText")
          values ($1,$2,$3,$4,$5,$6,$7)
          on conflict ("productId", locale) do update set name=excluded.name, "shortDescription"=excluded."shortDescription", description=excluded.description, "searchText"=excluded."searchText"`,
          [id, locale, `${slug(item.name).slice(0, 80).replace(/-+$/, '')}-${slug(item.ref)}`, item.name, short, item.description || null, search]);
      }

      // Variantes : on retrouve chacune par son SKU, sinon par son libellé (anciens SKU numérotés).
      const old = await q(`select v.id, v.sku, v."priceAmount", t.label from product_variants v
        left join attribute_values a on a."variantId"=v.id and a."optionId" is not null
        left join attribute_option_translations t on t."optionId"=a."optionId" and t.locale='fr'
        where v."productId"=$1`, [id]);
      await db.query('update product_variants set "isDefault"=false where "productId"=$1', [id]);
      const free = new Map(old.map((v) => [v.id, v]));
      const match = variants.map((v) => {
        const found = [...free.values()].find((o) => o.sku === v.sku);
        if (found) free.delete(found.id);
        return found;
      });
      variants.forEach((v, i) => {
        if (match[i]) return;
        const found = [...free.values()].find((o) => (v.label ? o.label && slug(o.label) === slug(v.label) : variants.length === 1));
        if (found) { match[i] = found; free.delete(found.id); }
      });
      for (const o of free.values()) {
        if ((await q('select 1 from order_lines where "variantId"=$1 limit 1', [o.id])).length) await db.query(`update product_variants set status='ARCHIVED' where id=$1`, [o.id]);
        else await db.query('delete from product_variants where id=$1', [o.id]);
      }
      for (const [position, v] of variants.entries()) {
        const o = match[position];
        const variantId = o?.id ?? randomUUID();
        if (o) {
          // keepPrice : un prix de vente saisi dans le back-office n'est jamais écrasé par un nouvel import.
          const price = item.keepPrice && !adopted ? o.priceAmount : v.price;
          await db.query('update product_variants set sku=$2, "priceAmount"=$3, position=$4, "isDefault"=$5, "updatedAt"=now() where id=$1', [variantId, v.sku, price, position, position === 0]);
        } else {
          await db.query(`insert into product_variants (id, "productId", sku, "priceAmount", position, "isDefault", "fulfillmentMode", "updatedAt")
            values ($1,$2,$3,$4,$5,$6,'DROPSHIP',now())`, [variantId, id, v.sku, v.price, position, position === 0]);
        }
        await db.query('insert into inventories ("variantId", "updatedAt") values ($1, now()) on conflict ("variantId") do nothing', [variantId]);
        await db.query('delete from attribute_values where "variantId"=$1', [variantId]);
        if (v.option) await db.query('insert into attribute_values (id, "attributeId", "variantId", "optionId") values ($1,$2,$3,$4)', [randomUUID(), v.option.attr, variantId, v.option.id]);
        v.id = variantId;
      }

      await db.query('delete from product_images where "productId"=$1', [id]);
      if (item.images.length) {
        await db.query(`insert into product_images (id, "productId", url, position)
          select gen_random_uuid(), $1, u, n - 1 from unnest($2::text[]) with ordinality as x(u, n)`, [id, item.images]);
      }

      for (const a of attrs) {
        await db.query('delete from attribute_values where "productId"=$1 and "attributeId"=$2', [id, a.id]);
        if (a.value) {
          const column = a.type === 'DATE' ? '"valueDate"' : '"valueText"';
          await db.query(`insert into attribute_values (id, "attributeId", "productId", ${column}) values ($1,$2,$3,$4)`, [randomUUID(), a.id, id, a.value]);
        }
      }

      const source = async (variantId, reference, cost, availability, isPrimary) => db.query(`
        insert into product_sources (id, "productId", "variantId", "supplierId", "externalReference", "costAmount", currency, mode, "isPrimary", "sourceAvailability", "syncStatus", "lastSyncedAt", "updatedAt")
        values ($1,$2,$3,$4,$5,$6,'EUR','DROPSHIP',$7,$8,'imported',now(),now())
        on conflict ("supplierId", "externalReference") do update set "variantId"=excluded."variantId", "costAmount"=excluded."costAmount", "sourceAvailability"=excluded."sourceAvailability", "lastSyncedAt"=now(), "updatedAt"=now()
        where product_sources."productId" = excluded."productId"
        returning id`, [randomUUID(), id, variantId, supplier, reference, cost, isPrimary, availability]);
      if (!(await source(null, item.sourceUrl, item.cost ?? null, item.availability ?? null, true)).rowCount) {
        throw new Error(`URL source déjà rattachée à un autre produit : ${item.sourceUrl}`);
      }
      for (const v of variants) {
        if (v.source) await source(v.id, v.source, null, v.inStock ? 1 : 0, false);
      }

      await db.query('commit');
      return created ? 'créé' : adopted ? 'repris (repassé en brouillon)' : 'mis à jour';
    } catch (e) {
      await db.query('rollback');
      throw e;
    }
  }

  return { q, supplierId, upsert };
}

/** `--dry-run` et `--limit N` (échantillon réparti sur tout le catalogue). */
export const args = () => {
  const i = process.argv.indexOf('--limit');
  return { dry: process.argv.includes('--dry-run'), limit: i > 0 ? Number(process.argv[i + 1]) : 0 };
};
export const sample = (items, limit) => (limit ? items.filter((_, i) => i % Math.max(1, Math.floor(items.length / limit)) === 0).slice(0, limit) : items);

export async function importAll(catalog, items) {
  const done = {};
  const errors = [];
  for (const [i, item] of items.entries()) {
    try {
      const what = await catalog.upsert(item);
      done[what] = (done[what] ?? 0) + 1;
    } catch (e) {
      errors.push(`${item.ref} : ${e.message.slice(0, 200)}`);
    }
    if ((i + 1) % 500 === 0) console.log(`  ${i + 1}/${items.length}`);
  }
  console.log('Résultat :', done);
  console.log(`Erreurs : ${errors.length}`);
  for (const e of errors.slice(0, 30)) console.log(`  ${e}`);
  return { done, errors };
}
