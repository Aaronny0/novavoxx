// Étape 1 : inventaire maxesport.gg
// - télécharge products.json (toutes les pages)
// - télécharge les sitemaps produits (EN, 1..5)
// - télécharge collections.json + produits par collection
// - fusionne le tout sans doublon dans inventaire.jsonl
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const OUT = path.join(ROOT, 'inventaire.jsonl');
const RAW = path.join(ROOT, 'raw');
fs.mkdirSync(RAW, { recursive: true });

const BASE = 'https://maxesport.gg';
const UA = 'Mozilla/5.0 (compatible; MaxesportInventaire/1.0)';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function getJSON(url, tries = 3) {
  for (let t = 1; t <= tries; t++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept': 'application/json' } });
      if (res.status === 429) {
        console.error(`429 sur ${url} — pause 5 min (essai ${t}/${tries})`);
        await sleep(5 * 60 * 1000);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (t === tries) throw e;
      await sleep(2000 * t);
    }
  }
}

async function getText(url, tries = 3) {
  for (let t = 1; t <= tries; t++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (res.status === 429) {
        console.error(`429 sur ${url} — pause 5 min (essai ${t}/${tries})`);
        await sleep(5 * 60 * 1000);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      if (t === tries) throw e;
      await sleep(2000 * t);
    }
  }
}

const manquants = [];

async function main() {
  // --- products.json pages ---
  const byHandle = new Map(); // handle -> product JSON
  let page = 1;
  while (true) {
    const url = `${BASE}/products.json?limit=250&page=${page}`;
    let data;
    try { data = await getJSON(url); }
    catch (e) { manquants.push({ handle: `__products_page_${page}`, raison: String(e.message) }); break; }
    const prods = data.products || [];
    fs.writeFileSync(path.join(RAW, `products_p${page}.json`), JSON.stringify(data));
    console.log(`products.json page ${page}: ${prods.length} produits`);
    if (prods.length === 0) break;
    for (const p of prods) byHandle.set(p.handle, p);
    page++;
    await sleep(1000);
  }
  console.log(`Total JSON: ${byHandle.size}`);

  // --- sitemaps produits (EN) ---
  const sitemapHandles = new Set();
  const sitemapIdx = await getText(`${BASE}/sitemap.xml`).then(t => {
    fs.writeFileSync(path.join(RAW, 'sitemap.xml'), t);
    return [...t.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
  }).catch(() => { manquants.push({ handle: '__sitemap_index', raison: 'échec' }); return []; });
  const prodSitemaps = sitemapIdx.filter(u => /\/sitemap_products_\d+\.xml/.test(u) && !u.includes('/fr/'));
  for (const su of prodSitemaps) {
    let xml;
    try { xml = await getText(su); }
    catch (e) { manquants.push({ handle: `__sitemap ${su}`, raison: String(e.message) }); continue; }
    fs.writeFileSync(path.join(RAW, path.basename(su).split('?')[0]), xml);
    const handles = [...xml.matchAll(/\/products\/([^?<\s]+)/g)].map(m => m[1]);
    for (const h of handles) sitemapHandles.add(h);
    console.log(`${su}: ${handles.length} URLs (cumul ${sitemapHandles.size})`);
    await sleep(1000);
  }

  // --- produits sitemap absents du JSON ---
  let extra = 0;
  for (const h of sitemapHandles) {
    if (byHandle.has(h)) continue;
    try {
      const p = await getJSON(`${BASE}/products/${h}.json`);
      if (p && p.product) { byHandle.set(h, p.product); extra++; }
    } catch (e) {
      manquants.push({ handle: h, raison: `sitemap, /products/${h}.json: ${e.message}` });
    }
    await sleep(1000);
  }
  console.log(`Récupérés hors JSON: ${extra}; manquants: ${manquants.length}`);

  // --- collections ---
  const collectionsOf = new Map(); // handle -> [collection titles]
  let cPage = 1;
  const allCollections = [];
  while (true) {
    let data;
    try { data = await getJSON(`${BASE}/collections.json?limit=250&page=${cPage}`); }
    catch (e) { manquants.push({ handle: `__collections_page_${cPage}`, raison: String(e.message) }); break; }
    const cols = data.collections || [];
    if (cols.length === 0) break;
    allCollections.push(...cols);
    cPage++;
    await sleep(1000);
  }
  console.log(`Collections: ${allCollections.length}`);
  fs.writeFileSync(path.join(RAW, 'collections.json'), JSON.stringify({ collections: allCollections }));
  for (const c of allCollections) {
    if (!c.published_at) continue;
    let pPage = 1;
    while (true) {
      let data;
      try { data = await getJSON(`${BASE}/collections/${c.handle}/products.json?limit=250&page=${pPage}`); }
      catch (e) { manquants.push({ handle: `__collection ${c.handle} page ${pPage}`, raison: String(e.message) }); break; }
      const prods = data.products || [];
      if (prods.length === 0) break;
      for (const p of prods) {
        const arr = collectionsOf.get(p.handle) || [];
        arr.push(c.title);
        collectionsOf.set(p.handle, arr);
        if (!byHandle.has(p.handle)) byHandle.set(p.handle, p); // produit vu uniquement via collection
      }
      pPage++;
      await sleep(1000);
    }
  }

  // --- inventaire.jsonl ---
  const lines = [];
  for (const [h, p] of byHandle) {
    lines.push(JSON.stringify({
      id: p.id,
      handle: p.handle,
      url: `${BASE}/products/${p.handle}`,
      title: p.title,
      vendor: p.vendor || '',
      product_type: p.product_type || '',
      tags: p.tags || '',
      collections: collectionsOf.get(p.handle) || [],
      body_html: p.body_html || '',
      variants: p.variants || [],
      options: p.options || [],
      images: (p.images || []).map(i => i.src),
      _source: 'json'
    }));
  }
  fs.writeFileSync(OUT, lines.join('\n') + '\n');
  fs.writeFileSync(path.join(ROOT, 'manquants_bruts.csv'),
    'handle,raison\n' + manquants.map(m => `"${m.handle}","${m.raison}"`).join('\n') + '\n');
  console.log(`Inventaire: ${lines.length} produits -> inventaire.jsonl`);
  console.log(`Sitemap handles: ${sitemapHandles.size}; présents inventaire: ${[...sitemapHandles].filter(h => byHandle.has(h)).length}`);
  if (manquants.length) console.log('Manquants (voir manquants_bruts.csv):', manquants.length);
}

main().catch(e => { console.error('FATAL', e); process.exit(1); });
