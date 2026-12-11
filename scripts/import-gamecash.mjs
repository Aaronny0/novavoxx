// Importe la collecte Gamecash (600 jeux, 200 articles) dans la boutique LOCALE.
//   node --env-file=.env scripts/import-gamecash.mjs --dry-run
//   node --env-file=.env scripts/import-gamecash.mjs [--limit 20]
//   --jeux ou --articles pour n'en traiter qu'une partie.
//   --telecharger-images-articles : copie les images des articles depuis la source (les images des jeux viennent de l'archive).
// Clé : l'URL source. Jeux en brouillon, SANS prix de vente : le prix d'occasion Gamecash est gardé en interne (product_sources.costAmount).
// Les notes et avis de la source ne sont pas repris. Contenus à usage privé : ne pas mettre en ligne.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { args, importAll, oneLine, openCatalog, openLocalDb, sample, slug } from './lib/import-catalog.mjs';
import { PLATFORMS, wanted } from './lib/rayons.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'gamecash-collecte');
const MEDIA = join(ROOT, 'apps', 'storefront', 'public', 'catalog', 'gamecash');
const NEWS_MEDIA = join(MEDIA, 'articles');
const { dry, limit } = args();
const only = process.argv.includes('--jeux') ? 'jeux' : process.argv.includes('--articles') ? 'articles' : null;
const download = process.argv.includes('--telecharger-images-articles');
const load = (f) => JSON.parse(readFileSync(join(SRC, f), 'utf8').replace(/^﻿/, ''));

/** « jj/mm/aaaa » → « aaaa-mm-jj », ou null si la date est absente ou impossible. */
const isoDate = (s) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s ?? '').trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? iso : null;
};
const paragraphs = (s) => String(s ?? '').replace(/\r/g, '').split('\n').map(oneLine).filter(Boolean);

// ── Jeux ─────────────────────────────────────────────────────────────────────
let missingImages = 0;
const games = sample(load('jeux_top600.json'), limit).map((g) => {
  const [category, platform] = PLATFORMS[g.plateforme] ?? ['games-other', oneLine(g.plateforme) || null];
  const rank = String(g.rang).padStart(3, '0');
  const images = [];
  for (let n = 0; n < g.images.length; n++) {
    const file = `${rank}_${n}.jpg`;
    if (existsSync(join(MEDIA, file))) images.push(`/catalog/gamecash/${file}`);
    else missingImages++;
  }
  const title = oneLine(g.titre);
  const released = isoDate(g.date_sortie);
  const price = Number(g.prix_occasion_eur) > 0 ? Math.round(Number(g.prix_occasion_eur) * 100) : null;
  return {
    ref: `GC-${g.rang}`,
    category,
    tree: wanted,
    brand: oneLine(g.editeur) || null,
    name: platform ? `${title} (${platform})` : title,
    description: paragraphs(g.description).join('\n\n'),
    short: { fr: ['Jeu d’occasion', platform].filter(Boolean).join(' · '), es: ['Juego de segunda mano', platform].filter(Boolean).join(' · ') },
    variants: [{ sku: `NV-GC-${g.rang}`, label: null, price: 0 }],
    keepPrice: true,
    images,
    sourceUrl: g.url,
    cost: price,
    availability: g.stock === 'En stock' ? 1 : 0,
    attributes: [
      { code: 'game_platform', type: 'TEXT', fr: 'Plateforme', es: 'Plataforma', value: platform },
      { code: 'game_genre', type: 'TEXT', fr: 'Genre', es: 'Género', value: oneLine(g.genre) || null },
      { code: 'release_date', type: 'DATE', fr: 'Date de sortie', es: 'Fecha de lanzamiento', value: released },
    ],
  };
});

// La référence reprend le rang ; elle doit rester attachée à la même URL d'une collecte à l'autre.
const byUrl = (items) => new Set(items.map((i) => i.sourceUrl)).size === items.length;
if (!byUrl(games)) throw new Error('Deux jeux partagent la même URL source.');

// ── Articles ─────────────────────────────────────────────────────────────────
const articles = sample(load('articles_200.json'), limit).map((a) => {
  const id = /-a(\d+)\.html?$/.exec(a.url)?.[1] ?? slug(a.url).slice(-20);
  const title = oneLine(a.titre);
  // Les lignes courtes sans ponctuation finale sont des intertitres.
  const body = paragraphs(a.texte).map((p) => (p.length < 80 && !/[.!?:;»"…)]$/.test(p) ? `### ${p}` : p)).join('\n\n');
  const ext = (/\.(jpe?g|png|webp)(?:\?|$)/i.exec(a.image)?.[1] ?? 'jpg').toLowerCase();
  return { id, slug: `${slug(title).slice(0, 80).replace(/-+$/, '')}-${id}`, title, body, date: /^\d{4}-\d{2}-\d{2}$/.test(a.date) ? a.date : null, url: a.url, image: a.image, file: `${id}.${ext}` };
});

const doGames = only !== 'articles';
const doArticles = only !== 'jeux';
if (doGames) {
  console.log(`Jeux : ${games.length} · sans prix d'occasion : ${games.filter((g) => g.cost === null).length} · images : ${games.reduce((n, g) => n + g.images.length, 0)} (introuvables : ${missingImages}) · sans date : ${games.filter((g) => !g.attributes[2].value).length}`);
}
if (doArticles) {
  console.log(`Articles : ${articles.length} · URL distinctes : ${new Set(articles.map((a) => a.url)).size} · sans date valide : ${articles.filter((a) => !a.date).length} · images déjà copiées : ${articles.filter((a) => existsSync(join(NEWS_MEDIA, a.file))).length}`);
}

const db = await openLocalDb({ readOnly: dry });
if (dry) {
  if (doGames) console.log('Exemple de jeu :', { ...games[0], tree: undefined, images: games[0].images.slice(0, 2) });
  if (doArticles) console.log('Exemple d’article :', { ...articles[0], body: articles[0].body.slice(0, 200) });
} else {
  const catalog = await openCatalog(db);
  if (doGames) {
    const supplier = await catalog.supplierId('Gamecash (collecte)', 'https://www.gamecash.fr');
    await importAll(catalog, games.map((g) => ({ ...g, supplier })));
  }
  if (doArticles) {
    let created = 0, updated = 0, copied = 0, refused = 0;
    const errors = [];
    for (const a of articles) {
      try {
        if (!a.date) throw new Error('date invalide');
        const target = join(NEWS_MEDIA, a.file);
        // Après un premier refus de la source (403), on n'insiste pas : l'article est importé sans image.
        if (download && !refused && !existsSync(target)) {
          const res = await fetch(a.image);
          if (res.ok && res.headers.get('content-type')?.startsWith('image/')) {
            mkdirSync(NEWS_MEDIA, { recursive: true });
            writeFileSync(target, Buffer.from(await res.arrayBuffer()));
            copied++;
          } else {
            refused = res.status;
          }
        }
        const image = existsSync(target) ? `/catalog/gamecash/articles/${a.file}` : null;
        const { rows } = await db.query(`
          insert into articles (id, slug, "sourceUrl", title, body, "imageUrl", "publishedAt", "updatedAt")
          values ($1,$2,$3,$4,$5,$6,$7,now())
          on conflict ("sourceUrl") do update set title=excluded.title, body=excluded.body, "imageUrl"=excluded."imageUrl", "publishedAt"=excluded."publishedAt", "updatedAt"=now()
          returning (xmax = 0) as inserted`, [randomUUID(), a.slug, a.url, a.title, a.body, image, a.date]);
        rows[0].inserted ? created++ : updated++;
      } catch (e) {
        errors.push(`${a.url} : ${e.message.slice(0, 160)}`);
      }
    }
    console.log(`Articles créés : ${created} · mis à jour : ${updated} · images copiées : ${copied} · erreurs : ${errors.length}`);
    if (refused) console.log(`Téléchargement des images refusé par la source (${refused}) : arrêté.`);
    for (const e of errors.slice(0, 20)) console.log(`  ${e}`);
  }
}
await db.end();
