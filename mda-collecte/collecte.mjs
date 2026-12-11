/**
 * mda-collecte/collecte.mjs
 * Collecte complète de https://www.mda-electromenager.com/fr/a/*
 * - Lit le sitemap, extrait les URLs /fr/a/
 * - Pour chaque article : parse HTML (carac., EAN, prix, dispo, images)
 * - Télécharge les images dans images/<slug>/
 * - Écrit products.jsonl (reprise automatique)
 * - Journal dans journal.log, échecs dans manquants.csv
 */

import fs   from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import http  from 'node:http';
import { URL } from 'node:url';

// ── Chemins ──────────────────────────────────────────────────────────────────
const ROOT     = path.resolve('mda-collecte');
const IMG_DIR  = path.join(ROOT, 'images');
const PRODUCTS = path.join(ROOT, 'products.jsonl');
const MANQUANT = path.join(ROOT, 'manquants.csv');
const JOURNAL  = path.join(ROOT, 'journal.log');
const INV_FILE = path.join(ROOT, 'inventaire.txt');
for (const d of [ROOT, IMG_DIR]) fs.mkdirSync(d, { recursive: true });

// ── Logging ───────────────────────────────────────────────────────────────────
function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  fs.appendFileSync(JOURNAL, line);
}

// ── manquants.csv ─────────────────────────────────────────────────────────────
if (!fs.existsSync(MANQUANT)) fs.writeFileSync(MANQUANT, 'url,raison\n');
function addManquant(url, raison) {
  fs.appendFileSync(MANQUANT, `"${url}","${String(raison).replace(/"/g,"'")}"\n`);
}

// ── Helpers ───────────────────────────────────────────────────────────────────
const sleep = ms => new Promise(r => setTimeout(r, ms));

/**
 * Requête HTTP(S) brute avec gestion 429/5xx/redirect, 3 essais.
 * Retourne { status, headers, body (Buffer) }
 */
function httpGet(rawUrl, opts = {}) {
  return new Promise((resolve, reject) => {
    const attempt = (url, redirects) => {
      if (redirects > 5) return reject(new Error('Trop de redirections'));
      const parsed = new URL(url);
      const lib = parsed.protocol === 'https:' ? https : http;
      const req = lib.get(url, {
        headers: {
          'User-Agent':      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',
          'Accept':          opts.accept || 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'fr-FR,fr;q=0.9',
          'Accept-Encoding': 'identity',
          ...(opts.headers || {}),
        },
        timeout: 30000,
      }, res => {
        if ([301,302,303,307,308].includes(res.statusCode)) {
          const loc = res.headers['location'];
          const next = loc.startsWith('http') ? loc : new URL(loc, url).href;
          res.resume();
          return attempt(next, redirects + 1);
        }
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      });
      req.on('error', reject);
      req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    };
    attempt(rawUrl, 0);
  });
}

/**
 * Fetch avec reprise 429 (pause 5 min) et 3 essais.
 */
let lastReqTime = 0;
async function fetch1(url, opts = {}) {
  for (let t = 1; t <= 3; t++) {
    // ~1 req/s
    const wait = 1050 - (Date.now() - lastReqTime);
    if (wait > 0) await sleep(wait);
    lastReqTime = Date.now();
    try {
      const r = await httpGet(url, opts);
      if (r.status === 429 || r.status === 503) {
        log(`HTTP ${r.status} sur ${url} — pause 5 min (essai ${t}/3)`);
        await sleep(5 * 60 * 1000);
        continue;
      }
      if (r.status === 403) {
        // Contournement : retry avec un User-Agent différent
        opts = { ...opts, headers: { ...(opts.headers||{}), 'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)' } };
        log(`HTTP 403 sur ${url} — retry UA alternatif (essai ${t}/3)`);
        await sleep(3000 * t);
        continue;
      }
      if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
      return r;
    } catch (e) {
      if (t === 3) throw e;
      log(`Erreur ${url} essai ${t}: ${e.message} — pause ${3*t}s`);
      await sleep(3000 * t);
    }
  }
  throw new Error('Échec après 3 essais');
}

// ── HTML helpers ──────────────────────────────────────────────────────────────
function decodeEntities(s) {
  return s
    .replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>')
    .replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'")
    .replace(/&nbsp;/g,' ').replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi,(_,h)=>String.fromCharCode(parseInt(h,16)));
}
function stripTags(s) {
  return decodeEntities((s||'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim());
}
function matchAll(str, re) {
  const res = []; let m;
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
  while ((m = g.exec(str)) !== null) res.push(m);
  return res;
}

// ── PHASE 1 : inventaire depuis sitemap ──────────────────────────────────────
async function buildInventaire() {
  log('Phase 1 : téléchargement du sitemap (tentatives illimitées, pause 5 min si bloqué)…');
  let xml = '';
  while (true) {
    try {
      const r = await fetch1('https://www.mda-electromenager.com/sitemap.xml', { accept: 'application/xml,text/xml' });
      xml = r.body.toString('utf8');
      if (xml.length > 10000) break;
      throw new Error(`Réponse trop courte (${xml.length} octets)`);
    } catch (e) {
      log(`Sitemap échoué : ${e.message} — nouvelle tentative dans 30s`);
      await sleep(30000);
    }
  }
  const urls = matchAll(xml, /<loc>(https:\/\/www\.mda-electromenager\.com\/fr\/a\/[^<]+)<\/loc>/)
    .map(m => m[1].trim());
  fs.writeFileSync(INV_FILE, urls.join('\n') + '\n');
  log(`Inventaire : ${urls.length} articles → inventaire.txt`);
  return urls;
}

// ── PHASE 2 : parse d'une page article ───────────────────────────────────────
function parsePage(url, html) {
  const rec = {
    url, reference:'', ean:'', titre:'', marque:'', categorie:'',
    prix:'', prix_barre:'', disponibilite:'', description:'',
    caracteristiques:{}, images:[], images_locales:[], collecte_le: new Date().toISOString(),
  };

  // ── JSON-LD (si présent) ──
  const ldMatch = html.match(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/i);
  if (ldMatch) {
    try {
      const ld = JSON.parse(ldMatch[1]);
      const prod = Array.isArray(ld) ? ld.find(x => x['@type']==='Product') : (ld['@type']==='Product' ? ld : null);
      if (prod) {
        rec.titre   = prod.name || '';
        rec.marque  = (prod.brand && prod.brand.name) || '';
        rec.ean     = prod.gtin13 || prod.gtin || prod.gtin8 || '';
        rec.description = stripTags(prod.description||'');
        const offer = prod.offers && (Array.isArray(prod.offers) ? prod.offers[0] : prod.offers);
        if (offer) {
          rec.prix          = offer.price != null ? String(offer.price) : '';
          rec.disponibilite = offer.availability ? offer.availability.replace(/.*\//,'') : '';
        }
      }
    } catch {}
  }

  // ── Titre (fallback) ──
  if (!rec.titre) {
    const t = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (t) rec.titre = stripTags(t[1]);
    if (!rec.titre) {
      const og = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i);
      if (og) rec.titre = decodeEntities(og[1]);
    }
  }

  // ── Référence ──
  const refM = html.match(/[Rr][ée]f(?:[ée]rence)?\s*:?\s*([A-Za-z0-9\-_.\/]{4,40})/);
  if (refM) rec.reference = refM[1].trim();

  // ── EAN ──
  if (!rec.ean) {
    const eanM = html.match(/EAN\s*[:\-]?\s*([0-9]{8,14})/i) || html.match(/([0-9]{13})/);
    if (eanM) rec.ean = eanM[1];
  }

  // ── Prix ──
  if (!rec.prix) {
    // cherche le prix principal (souvent dans un élément avec "prix-web" ou itemprop="price")
    const prM = html.match(/itemprop="price"[^>]*content="([^"]+)"/i)
              || html.match(/class="[^"]*prix[^"]*"[^>]*>\s*([\d\s,\.]+\s*€)/i)
              || html.match(/([\d]+[,\.][\d]{2})\s*€/);
    if (prM) rec.prix = prM[1].replace(/\s/g,'');
  }

  // ── Prix barré ──
  const prbM = html.match(/prix[_-]barre[^>]*>\s*([\d,\.]+)\s*€/i)
             || html.match(/class="[^"]*old[^"]*"[^>]*>\s*([\d\s,\.]+\s*€)/i);
  if (prbM) rec.prix_barre = prbM[1].replace(/\s/g,'');

  // ── Disponibilité ──
  if (!rec.disponibilite) {
    if (/disponible/i.test(html))        rec.disponibilite = 'Disponible';
    else if (/rupture/i.test(html))      rec.disponibilite = 'Rupture de stock';
    else if (/command[ae]ble/i.test(html)) rec.disponibilite = 'Commandable';
  }

  // ── Catégorie (fil d'Ariane) ──
  // cherche <nav aria-label="breadcrumb"> ou class contenant breadcrumb
  const bcM = html.match(/(?:aria-label="[Bb]readcrumb"|class="[^"]*breadcrumb[^"]*")[^>]*>([\s\S]*?)<\/(?:nav|ol|ul)>/i);
  if (bcM) {
    const items = matchAll(bcM[1], /<(?:li|a|span)[^>]*>([\s\S]*?)<\/(?:li|a|span)>/i)
      .map(m => stripTags(m[1])).filter(s => s.length > 1 && !/^\s*$/.test(s));
    if (items.length) rec.categorie = items.join(' > ');
  }

  // ── Description ──
  if (!rec.description) {
    const dM = html.match(/itemprop="description"[^>]*>([\s\S]*?)<\/[a-z]+>/i)
             || html.match(/class="[^"]*description[^"]*"[^>]*>([\s\S]*?)<\/(?:div|p|section)>/i);
    if (dM) rec.description = stripTags(dM[1]).slice(0,2000);
  }

  // ── Caractéristiques (paires clé/valeur dans les tableaux ou listes de définition) ──
  // <th>Clé</th><td>Valeur</td> ou <dt>…</dt><dd>…</dd>
  const rows = matchAll(html, /<tr[^>]*>([\s\S]*?)<\/tr>/i);
  for (const row of rows) {
    const cells = matchAll(row[1], /<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/i).map(c => stripTags(c[1]));
    if (cells.length === 2 && cells[0] && cells[1] && cells[0].length < 80) {
      rec.caracteristiques[cells[0]] = cells[1];
    }
  }
  // <dt>/<dd>
  const dts = matchAll(html, /<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/i);
  for (const d of dts) {
    const k = stripTags(d[1]), v = stripTags(d[2]);
    if (k && v && k.length < 80) rec.caracteristiques[k] = v;
  }
  // EAN depuis caractéristiques
  if (!rec.ean && rec.caracteristiques['EAN']) rec.ean = rec.caracteristiques['EAN'];
  // Marque depuis caractéristiques
  if (!rec.marque) {
    rec.marque = rec.caracteristiques['Marque'] || rec.caracteristiques['Marque compatible'] || '';
  }

  // ── Images ──
  const imgUrls = new Set();
  // og:image
  const ogImgs = matchAll(html, /<meta[^>]+property="og:image(?::[^"]*)"[^>]+content="([^"]+)"/i);
  for (const m of ogImgs) if (m[1].startsWith('http')) imgUrls.add(m[1]);
  // <img> avec src contenant /media/ ou /images/ ou /img/
  const imgs = matchAll(html, /<img[^>]+src="(https?:\/\/[^"]*(?:\/media\/|\/images?\/|\/img\/|cdnmda)[^"]*)"/i);
  for (const m of imgs) imgUrls.add(m[1].split('?')[0]);
  // data-src (lazy loading)
  const lazy = matchAll(html, /data-src="(https?:\/\/[^"]*(?:\/media\/|\/images?\/|\/img\/|cdnmda)[^"]*)"/i);
  for (const m of lazy) imgUrls.add(m[1].split('?')[0]);
  rec.images = [...imgUrls];

  return rec;
}

// ── PHASE 3 : téléchargement des images ──────────────────────────────────────
async function downloadImages(rec) {
  if (!rec.images.length) return;
  const slug = path.basename(rec.url);
  const dir  = path.join(IMG_DIR, slug);
  fs.mkdirSync(dir, { recursive: true });
  for (const imgUrl of rec.images) {
    const fname = path.basename(new URL(imgUrl).pathname).replace(/[?#].*/,'') || 'img.jpg';
    const dest  = path.join(dir, fname);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 500) {
      rec.images_locales.push(path.relative(ROOT, dest).replace(/\\/g,'/'));
      continue;
    }
    try {
      const r = await httpGet(imgUrl, { accept: 'image/*' });
      if (r.status === 200) {
        fs.writeFileSync(dest, r.body);
        rec.images_locales.push(path.relative(ROOT, dest).replace(/\\/g,'/'));
      }
    } catch (e) {
      log(`Image échouée ${imgUrl}: ${e.message}`);
    }
    await sleep(300);
  }
}

// ── MAIN ──────────────────────────────────────────────────────────────────────
async function main() {
  log('=== Démarrage collecte MDA ===');

  // Phase 1 : inventaire
  let urls;
  if (fs.existsSync(INV_FILE) && fs.statSync(INV_FILE).size > 100) {
    urls = fs.readFileSync(INV_FILE, 'utf8').split('\n').map(s=>s.trim()).filter(Boolean);
    log(`Inventaire chargé depuis cache : ${urls.length} articles`);
  } else {
    urls = await buildInventaire();
  }

  // Phase 2+3 : articles
  // Reprise : set des URLs déjà dans products.jsonl
  const done = new Set();
  if (fs.existsSync(PRODUCTS)) {
    for (const line of fs.readFileSync(PRODUCTS,'utf8').split('\n')) {
      if (!line.trim()) continue;
      try { done.add(JSON.parse(line).url); } catch {}
    }
  }
  log(`Reprise : ${done.size} articles déjà collectés, ${urls.length - done.size} restants`);

  let count = done.size, errors = 0;
  for (const url of urls) {
    if (done.has(url)) continue;
    try {
      const r = await fetch1(url, { accept: 'text/html' });
      const html = r.body.toString('utf8');
      const rec  = parsePage(url, html);
      await downloadImages(rec);
      fs.appendFileSync(PRODUCTS, JSON.stringify(rec) + '\n');
      done.add(url);
      count++;
      if (count % 50 === 0) log(`Progression : ${count}/${urls.length} articles (dernier : ${path.basename(url)})`);
    } catch (e) {
      errors++;
      log(`ÉCHEC ${url}: ${e.message}`);
      addManquant(url, e.message);
    }
  }

  // Rapport final
  log(`=== Collecte terminée : ${count} collectés, ${errors} manquants sur ${urls.length} ===`);
  const report = [
    `# Rapport MDA`,
    `- Date : ${new Date().toISOString()}`,
    `- Articles inventaire : ${urls.length}`,
    `- Articles collectés  : ${count}`,
    `- Manquants           : ${errors}`,
  ].join('\n');
  fs.writeFileSync(path.join(ROOT, 'rapport.md'), report + '\n');
}

main().catch(e => { log(`FATAL: ${e.stack}`); process.exit(1); });
