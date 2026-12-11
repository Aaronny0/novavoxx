// collecte.mjs — mission complète maxesport.gg
// Phases : A inventaire (réutilise raw/), B pages HTML, C parse+images+products.jsonl, D rapport.
// Reprend là où il s'est arrêté. 1 req/s vers maxesport.gg ; 429 => pause 5 min ; 3 essais puis manquants.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve('maxesport-collecte');
const RAW = path.join(ROOT, 'raw');
const PAGES = path.join(RAW, 'pages');
const SOLO = path.join(RAW, 'solo');
const COLS = path.join(RAW, 'colls');
const IMG = path.join(ROOT, 'images');
const DATA = path.join(ROOT, 'maxesport_data');
for (const d of [ROOT, RAW, PAGES, SOLO, COLS, IMG, DATA]) fs.mkdirSync(d, { recursive: true });

const BASE = 'https://maxesport.gg';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const PARSER_V = 1;
const JOURNAL = path.join(ROOT, 'journal.log');
const PRODUITS = path.join(DATA, 'products.jsonl');
const MANQUANTS = path.join(ROOT, 'manquants.csv');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const now = () => new Date().toISOString();

function log(msg) {
  try { fs.appendFileSync(JOURNAL, `[${now()}] ${msg}\n`); } catch {}
  try { fs.appendFileSync(JOURNAL, '', 'a'); } catch {}
}
const manquants = [];
function addManquant(handle, raison, etape) {
  manquants.push({ handle, raison, etape });
  fs.writeFileSync(MANQUANTS, 'handle,etape,raison\n' + manquants.map(m =>
    `${JSON.stringify(m.handle)},${m.etape},"${String(m.raison).replace(/"/g, "'")}"`).join('\n') + '\n');
  log(`MANQUANT ${handle} [${etape}]: ${raison}`);
}

// ---------- HTTP ----------
let lastSiteReq = 0;
async function siteFetch(url, opts = {}) {
  // limite ~1 req/s vers maxesport.gg
  const wait = 1000 - (Date.now() - lastSiteReq);
  if (wait > 0) await sleep(wait);
  lastSiteReq = Date.now();
  return rawFetch(url, opts);
}
async function rawFetch(url, opts = {}) {
  for (let t = 1; t <= 3; t++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': opts.accept || '*/*' }, redirect: 'follow' });
      if (res.status === 429) {
        log(`429 sur ${url} — pause 5 min (essai ${t}/3)`);
        await sleep(5 * 60 * 1000);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    } catch (e) {
      if (t === 3) throw e;
      await sleep(5000 * t);
    }
  }
}

// ---------- utilitaires ----------
function stripHtml(s) {
  return (s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ').trim();
}

// Parse la fiche technique + EAN depuis le HTML
function parsePage(html, invProduct) {
  const out = { specs: {}, ean: '', sku: '' };
  const text = stripHtml(html);

  // EAN / SKU
  let m = text.match(/\bEAN\s*:?\s*([0-9]{8,14})/i);
  if (m) out.ean = m[1];
  m = text.match(/\bSKU\s*:?\s*([A-Za-z0-9._-]{4,})/);
  if (m) out.sku = m[1];
  if (!out.ean) {
    const bc = (invProduct.variants || []).map(v => v && v.barcode).find(b => b && /^[0-9]{8,14}$/.test(String(b)));
    if (bc) out.ean = String(bc);
  }

  // tables <table> -> specs (clé = 1re cellule, valeur = reste joint par " / ")
  for (const tm of html.matchAll(/<table[\s\S]*?<\/table>/gi)) {
    const table = tm[0];
    for (const rm of table.matchAll(/<tr[\s\S]*?<\/tr>/gi)) {
      const cells = [...rm[0].matchAll(/<(th|td)[^>]*>([\s\S]*?)<\/\1>/gi)].map(c => stripHtml(c[2]));
      if (cells.length >= 2 && cells[0] && cells.slice(1).join('')) {
        const k = cells[0];
        const v = cells.slice(1).join(' / ');
        if (k.length <= 60 && !/^\d+([.,]\d+)?$/.test(k)) out.specs[k] = v;
      }
    }
  }
  // listes de définitions <dl>
  for (const dm of html.matchAll(/<dl[\s\S]*?<\/dl>/gi)) {
    const items = [...dm[0].matchAll(/<(dt|dd)[^>]*>([\s\S]*?)<\/\1>/gi)].map(x => ({ t: x[1], v: stripHtml(x[2]) }));
    for (let i = 0; i < items.length - 1; i++) {
      if (items[i].t === 'dt' && items[i + 1].t === 'dd' && items[i].v && items[i + 1].v)
        out.specs[items[i].v] = items[i + 1].v;
    }
  }
  // paires div/span répétées "libellé" / "valeur" (fiche technique Shopify courante)
  for (const pm of html.matchAll(/<div[^>]*class="[^"]*(?:spec|feature|metafield|fiche)[^"]*"[^>]*>([\s\S]*?)<\/div>/gi)) {
    const inner = pm[1];
    const parts = [...inner.matchAll(/<span[^>]*>([\s\S]*?)<\/span>|<p[^>]*>([\s\S]*?)<\/p>|<h\d[^>]*>([\s\S]*?)<\/h\d>/gi)]
      .map(x => stripHtml(x[1] || x[2] || x[3])).filter(Boolean);
    if (parts.length === 2) out.specs[parts[0]] = parts[1];
  }
  return out;
}

function safeName(s) { return s.replace(/[^a-zA-Z0-9._-]/g, '_'); }

async function downloadImages(product, imagesUrls) {
  const dir = path.join(IMG, product.handle);
  const locals = [];
  if (!imagesUrls.length) return locals;
  fs.mkdirSync(dir, { recursive: true });
  let n = 0;
  for (const url of imagesUrls) {
    let base = safeName(path.basename(new URL(url).pathname));
    if (!/\.(jpe?g|png|gif|webp|svg)$/i.test(base)) base += '.jpg';
    let file = path.join(dir, base);
    if (fs.existsSync(file) && fs.statSync(file).size > 0) { locals.push(path.relative(ROOT, file).replace(/\\/g, '/')); continue; }
    try {
      const res = await rawFetch(url, { accept: 'image/*' });
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(file, buf);
      locals.push(path.relative(ROOT, file).replace(/\\/g, '/'));
      n++;
    } catch (e) {
      addManquant(product.handle, `image ${url}: ${e.message}`, 'images');
    }
  }
  return locals;
}

// ---------- PHASE A : inventaire ----------
async function inventaire() {
  const invFile = path.join(ROOT, 'inventaire.jsonl');
  const byHandle = new Map();

  // products.json en cache
  const pages = fs.readdirSync(RAW).filter(f => /^products_p\d+\.json$/.test(f));
  let jsonCount = 0;
  for (const f of pages) {
    const data = JSON.parse(fs.readFileSync(path.join(RAW, f), 'utf8'));
    for (const p of (data.products || [])) { byHandle.set(p.handle, p); jsonCount++; }
  }
  if (byHandle.size === 0) {
    let page = 1;
    while (true) {
      const url = `${BASE}/products.json?limit=250&page=${page}`;
      let data;
      try { data = await (await siteFetch(url, { accept: 'application/json' })).json(); }
      catch (e) { addManquant(`__products_page_${page}`, e.message, 'inventaire'); break; }
      fs.writeFileSync(path.join(RAW, `products_p${page}.json`), JSON.stringify(data));
      const prods = data.products || [];
      log(`products.json page ${page}: ${prods.length}`);
      if (!prods.length) break;
      for (const p of prods) byHandle.set(p.handle, p);
      page++;
    }
  }
  log(`Inventaire: ${byHandle.size} produits depuis products.json (cache ${pages.length} pages)`);

  // sitemaps (cache ou téléchargement)
  const sitemapHandles = new Set();
  let smFiles = fs.readdirSync(RAW).filter(f => /^sitemap_products_\d+\.xml$/.test(f));
  if (smFiles.length === 0) {
    const idx = await (await rawFetch(`${BASE}/sitemap.xml`)).text();
    fs.writeFileSync(path.join(RAW, 'sitemap.xml'), idx);
    const urls = [...idx.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1].replace(/&amp;/g, '&'))
      .filter(u => /\/sitemap_products_\d+\.xml/.test(u) && !u.includes('/fr/'));
    for (const su of urls) {
      const xml = await (await siteFetch(su)).text();
      const name = path.basename(new URL(su).pathname);
      fs.writeFileSync(path.join(RAW, name), xml);
    }
    smFiles = fs.readdirSync(RAW).filter(f => /^sitemap_products_\d+\.xml$/.test(f));
  }
  for (const f of smFiles) {
    const xml = fs.readFileSync(path.join(RAW, f), 'utf8');
    for (const mm of xml.matchAll(/\/products\/([^?<\s]+)/g)) sitemapHandles.add(mm[1]);
  }
  log(`Sitemaps: ${sitemapHandles.length} handles`);

  // sitemap sans JSON -> /products/<handle>.json (cache raw/solo)
  for (const h of sitemapHandles) {
    if (byHandle.has(h)) continue;
    const cache = path.join(SOLO, `${h}.json`);
    try {
      let p;
      if (fs.existsSync(cache)) p = JSON.parse(fs.readFileSync(cache, 'utf8'));
      else {
        const d = await (await siteFetch(`${BASE}/products/${h}.json`, { accept: 'application/json' })).json();
        p = d.product; fs.writeFileSync(cache, JSON.stringify(p));
      }
      if (p) byHandle.set(h, p);
    } catch (e) { addManquant(h, `sitemap/produit: ${e.message}`, 'inventaire'); }
  }
  log(`Après fusion sitemap: ${byHandle.size} produits`);

  // collections (mapping handle -> titres)
  const collectionsOf = new Map();
  let cols = [];
  const colCache = path.join(RAW, 'collections.json');
  if (fs.existsSync(colCache)) cols = JSON.parse(fs.readFileSync(colCache, 'utf8')).collections || [];
  else {
    let cp = 1;
    while (true) {
      let data;
      try { data = await (await siteFetch(`${BASE}/collections.json?limit=250&page=${cp}`, { accept: 'application/json' })).json(); }
      catch (e) { addManquant(`__collections_page_${cp}`, e.message, 'inventaire'); break; }
      cols.push(...(data.collections || []));
      if (!(data.collections || []).length) break;
      cp++;
    }
    fs.writeFileSync(colCache, JSON.stringify({ collections: cols }));
  }
  log(`Collections: ${cols.length}`);
  for (const c of cols) {
    if (c.published_at === null) continue;
    let cp = 1;
    while (true) {
      const cache = path.join(COLS, `${c.handle}_p${cp}.json`);
      let prods;
      if (fs.existsSync(cache)) prods = JSON.parse(fs.readFileSync(cache, 'utf8')).products || [];
      else {
        let data;
        try { data = await (await siteFetch(`${BASE}/collections/${c.handle}/products.json?limit=250&page=${cp}`, { accept: 'application/json' })).json(); }
        catch (e) { addManquant(`__collection_${c.handle}_p${cp}`, e.message, 'inventaire'); break; }
        prods = data.products || [];
        fs.writeFileSync(cache, JSON.stringify(data));
      }
      if (!prods.length) break;
      for (const p of prods) {
        const a = collectionsOf.get(p.handle) || [];
        a.push(c.title);
        collectionsOf.set(p.handle, a);
        if (!byHandle.has(p.handle)) byHandle.set(p.handle, p);
      }
      if (prods.length < 250) break;
      cp++;
    }
  }

  // inventaire.jsonl
  const lines = [];
  for (const [h, p] of byHandle) {
    lines.push(JSON.stringify({
      id: p.id, handle: p.handle, url: `${BASE}/products/${p.handle}`,
      title: p.title, vendor: p.vendor || '', product_type: p.product_type || '',
      tags: p.tags || '', collections: [...new Set(collectionsOf.get(p.handle) || [])],
      body_html: p.body_html || '', variants: p.variants || [], options: p.options || [],
      images: (p.images || []).map(i => i.src),
    }));
  }
  fs.writeFileSync(invFile, lines.join('\n') + '\n');
  log(`Inventaire écrit: ${lines.length} produits -> inventaire.jsonl`);
  return lines.length;
}

// ---------- PHASE B : pages HTML ----------
async function fetchPages(inv) {
  let done = 0, fetched = 0;
  for (const p of inv) {
    const file = path.join(PAGES, `${p.handle}.html`);
    if (fs.existsSync(file) && fs.statSync(file).size > 1000) { done++; continue; }
    try {
      const res = await siteFetch(`${BASE}/products/${p.handle}`, { accept: 'text/html' });
      const html = await res.text();
      if (html.length < 1000) throw new Error(`page trop courte (${html.length})`);
      fs.writeFileSync(file, html);
      fetched++;
      if (fetched % 50 === 0) log(`Pages: ${fetched} téléchargées (avance ${done + fetched}/${inv.length})`);
    } catch (e) {
      const body = e.message;
      addManquant(p.handle, `page: ${body}`, 'pages');
    }
    done++;
  }
  log(`Pages HTML: terminé (${fetched} nouvelles, ${inv.length - fetched} en cache)`);
}

// ---------- PHASE C : parse + images + produits ----------
async function buildProducts(inv) {
  // reprise
  const doneHandles = new Set();
  const doneV = new Map();
  if (fs.existsSync(PRODUITS)) {
    for (const line of fs.readFileSync(PRODUITS, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const o = JSON.parse(line);
        doneHandles.add(o.handle);
        doneV.set(o.handle, o.parser_v || 0);
      } catch {}
    }
  }
  log(`Reprise: ${doneHandles.size} produits déjà dans products.jsonl`);

  let count = doneHandles.size, imgs = 0;
  const total = inv.length;
  for (const p of inv) {
    const stale = doneV.has(p.handle) && doneV.get(p.handle) < PARSER_V;
    if (doneHandles.has(p.handle) && !stale) continue;
    const pageFile = path.join(PAGES, `${p.handle}.html`);
    const html = fs.existsSync(pageFile) ? fs.readFileSync(pageFile, 'utf8') : '';
    if (!html) { addManquant(p.handle, 'pas de HTML local', 'produits'); continue; }
    const parsed = parsePage(html, p);

    // images
    const imagesLocales = await downloadImages(p, p.images || []);
    imgs += imagesLocales.length;

    const rec = {
      id: p.id, handle: p.handle, url: `${BASE}/products/${p.handle}`,
      title: p.title, vendor: p.vendor || '', product_type: p.product_type || '',
      tags: p.tags || '', collections: p.collections || [],
      body_html: p.body_html || '', specs: parsed.specs, ean: parsed.ean,
      variants: (p.variants || []).map(v => ({
        id: v.id, title: v.title, sku: v.sku || '', barcode: v.barcode || '',
        price: v.price != null ? v.price / 100 : '',
        compare_at_price: v.compare_at_price != null ? v.compare_at_price / 100 : '',
        available: v.available, grams: v.grams,
      })),
      options: (p.options || []).map(o => ({ name: o.name, values: o.values })),
      images: p.images || [], images_locales: imagesLocales,
      collecte_le: now(), parser_v: PARSER_V,
    };
    // remplace l'ancienne ligne si elle existe (re-parse)
    if (doneHandles.has(p.handle)) {
      const all = fs.readFileSync(PRODUITS, 'utf8').split('\n').filter(Boolean);
      const kept = all.filter(l => { try { return JSON.parse(l).handle !== p.handle; } catch { return true; } });
      kept.push(JSON.stringify(rec));
      fs.writeFileSync(PRODUITS, kept.join('\n') + '\n');
    } else {
      fs.appendFileSync(PRODUITS, JSON.stringify(rec) + '\n');
    }
    count++;
    if (count % 50 === 0) log(`Produits: ${count}/${total} (dernier: ${p.handle})`);
  }
  log(`Produits écrits: ${count}/${total}`);
  return { count, imgs };
}

// ---------- PHASE D : rapport ----------
async function rapport(inv, res) {
  const lines = fs.readFileSync(PRODUITS, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const parMarque = {}, parCollection = {};
  let eans = 0, photos = 0;
  for (const p of lines) {
    const m = p.vendor || '(sans marque)';
    parMarque[m] = (parMarque[m] || 0) + 1;
    for (const c of (p.collections || [])) parCollection[c] = (parCollection[c] || 0) + 1;
    if (p.ean) eans++;
    photos += (p.images_locales || []).length;
  }
  const invCount = inv.length;
  const rep = [
    '# Rapport de collecte maxesport.gg', '',
    `- Généré le : ${now()}`,
    `- Produits trouvés (inventaire) : ${invCount}`,
    `- Produits collectés (products.jsonl) : ${lines.length}`,
    `- Manquants : ${manquants.length} (détail dans manquants.csv)`,
    `- Photos téléchargées : ${photos}`,
    `- EAN trouvés : ${eans}`, '',
    '## Par marque', '',
    ...Object.entries(parMarque).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k} : ${v}`), '',
    '## Par collection', '',
    ...Object.entries(parCollection).sort((a, b) => b[1] - a[1]).map(([k, v]) => `- ${k} : ${v}`), '',
  ].join('\n');
  fs.writeFileSync(path.join(ROOT, 'rapport.md'), rep);
  log(`Rapport écrit. Trouvés=${invCount}, collectés=${lines.length}, manquants=${manquants.length}, photos=${photos}`);
}

// ---------- MAIN ----------
async function main() {
  log('=== Démarrage collecte.mjs ===');
  // Phase A
  let invCount = 0;
  const invLines = fs.existsSync(path.join(ROOT, 'inventaire.jsonl')) ? null : await inventaire();
  if (invLines != null) invCount = invLines;
  const inv = fs.readFileSync(path.join(ROOT, 'inventaire.jsonl'), 'utf8').split('\n')
    .filter(Boolean).map(l => JSON.parse(l));
  invCount = inv.length;
  log(`Inventaire chargé: ${invCount} produits`);

  // Phase B
  await fetchPages(inv);

  // Phase C
  const res = await buildProducts(inv);

  // Phase D
  await rapport(inv, res);
  log('=== Collecte terminée ===');
}
main().catch(e => { log(`FATAL: ${e.stack}`); process.exit(1); });
