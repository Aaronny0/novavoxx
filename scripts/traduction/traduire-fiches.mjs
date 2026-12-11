/**
 * Passe en espagnol les fiches « libellé : valeur » restées en français, à partir des dictionnaires voisins.
 * Une ligne que les dictionnaires ne couvrent pas et qui est en français est retirée de la fiche.
 *
 *   node scripts/traduction/traduire-fiches.mjs              aperçu, rien n'est écrit
 *   node scripts/traduction/traduire-fiches.mjs --appliquer  écrit, après sauvegarde des textes d'origine
 *   node scripts/traduction/traduire-fiches.mjs --restaurer <fichier.jsonl>
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = dirname(fileURLToPath(import.meta.url));
process.loadEnvFile(join(here, '../../.env'));

const dictionary = (file) =>
  new Map(
    readFileSync(join(here, file), 'utf8')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        // Les libellés contiennent parfois « = » : la séparation est le dernier.
        const i = line.lastIndexOf('=');
        return [line.slice(0, i), line.slice(i + 1)];
      }),
  );
const LABELS = dictionary('fiches-libelles.txt');
const VALUES = dictionary('fiches-valeurs.txt');

const FRENCH =
  /[âèêàùçôîœ]|(?<!\p{L})(le|les|des|du|avec|pour|sans|et|oui|non|aux|une|dans|ou|nbre|nombre|puissance|capacité|couleur|autres?|filtre|cordon|poignée|écran|ecran|technologie|système|fonction|classe|couvercle|tiroir|porte|vitesse|réglable|câble|eau|linge|lavage|vaisselle|four|froid|vapeur|appareil|durée|conso|niveau|largeur|hauteur|longueur|prise|voyant|piles|batterie|cuisson|plaque|brosse|sac|pied|température|éclairage|noir|blanc|bleu|rouge|vert|gris foncé|acier|verre|bois|réfrigérateur|congélateur|aspirateur|enceinte|casque|montre|souris|clavier|imprimante|housse|étui|coque|chargeur|support|lecteur|capteur|mémoire|jusqu|affichage|connectique|conditionnement|plateaux|sécurité|réglage|départ|poids|taille|avant|arrière|matière|nature|grille|bouton|touche|fixation|sortie|entrée|compatible avec)(?!\p{L})|(?<!\p{L})[dl]['’]/iu;

const SAR_NOTE = 'El índice SAR mide la exposición a las ondas electromagnéticas (máximo legal: 2 W/kg en cabeza y tronco, 4 W/kg en extremidades)';

const normalize = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const units = (s) => s.replace(/(\d)\s?Go\b/g, '$1 GB').replace(/(\d)\s?To\b/g, '$1 TB');

/** Valeur en espagnol, ou null si elle reste en français. */
function value(raw) {
  const v = raw.trim();
  if (VALUES.has(v)) return VALUES.get(v);
  if (/^Le (DAS|débit d)/i.test(v)) return SAR_NOTE;
  const parts = v.split(', ');
  if (parts.length > 1 && parts.every((p) => VALUES.has(p) || !FRENCH.test(p))) return units(parts.map((p) => VALUES.get(p) ?? p).join(', '));
  const out = units(v.replace(/^Oui\b/, 'Sí').replace(/^Non\b/, 'No'));
  return FRENCH.test(out) ? null : out;
}

/** « Libellé : valeur » en espagnol, ou null s'il faut retirer la ligne. */
function pair(label, raw) {
  const l = LABELS.get(label) ?? (FRENCH.test(label) ? null : label);
  const v = value(raw);
  return l && v ? [l, v] : null;
}

function description(text) {
  return text
    .split('\n')
    .flatMap((line) => {
      const m = line.match(/^- \*\*(.+?)\*\* : (.*?)\r?$/);
      if (!m) return [line];
      const p = pair(m[1], m[2]);
      return p ? [`- **${p[0]}** : ${p[1]}`] : [];
    })
    .join('\n');
}

/** Résumés du type « MARQUE · Libellé : valeur · … » (séparateur « , » dans les descriptions SEO). */
function summary(text, separator) {
  return text
    .split(separator)
    .flatMap((part) => {
      const m = part.match(/^(.*?\. )?([^:]+?) : (.*)$/);
      if (!m) return [part];
      const p = pair(m[2], m[3]);
      return p ? [`${m[1] ?? ''}${p[0]} : ${p[1]}`] : m[1] ? [m[1].trim()] : [];
    })
    .join(separator);
}

const NAME_WORDS = { Noir: 'Negro', Blanc: 'Blanco', Bleu: 'Azul', Rouge: 'Rojo', Vert: 'Verde', Jaune: 'Amarillo', Argent: 'Plata', Titane: 'Titanio', Sauge: 'Verde salvia' };
const productName = (name) => units(name.replace(new RegExp(`(?<!\\p{L})(${Object.keys(NAME_WORDS).join('|')})(?!\\p{L})`, 'gu'), (w) => NAME_WORDS[w]));

const COLUMNS = ['name', 'shortDescription', 'description', 'seoTitle', 'seoDescription', 'searchText'];
const update = (db, row) =>
  db.query(`update product_translations set ${COLUMNS.map((c, i) => `"${c}" = $${i + 2}`).join(', ')} where "productId" = $1 and locale = 'es'`, [row.productId, ...COLUMNS.map((c) => row[c])]);

const db = new pg.Client({ connectionString: process.env.DATABASE_URL.split('?')[0] });
await db.connect();

async function write(rows) {
  await db.query('begin');
  for (const row of rows) await update(db, row);
  await db.query('commit');
}

const [mode, file] = process.argv.slice(2);
if (mode === '--restaurer') {
  const rows = readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  await write(rows);
  console.log(`${rows.length} fiches restaurées`);
} else {
  const { rows } = await db.query(
    `select "productId", ${COLUMNS.map((c) => `"${c}"`).join(', ')} from product_translations where locale = 'es' and description like '%### Características%'`,
  );
  let lines = 0;
  let removed = 0;
  const count = (s) => (s.match(/^- \*\*/gm) ?? []).length;
  const before = [];
  const after = [];
  for (const row of rows) {
    const next = { ...row };
    next.description = description(row.description);
    next.name = productName(row.name);
    if (row.shortDescription) next.shortDescription = summary(row.shortDescription, ' · ');
    if (row.seoDescription) next.seoDescription = summary(row.seoDescription, ', ');
    if (row.seoTitle) next.seoTitle = productName(row.seoTitle);
    // Le texte de recherche commence par le nom : on remplace les parties modifiées.
    next.searchText = row.searchText.replace(normalize(row.name), normalize(next.name));
    if (row.shortDescription) next.searchText = next.searchText.replace(normalize(row.shortDescription), normalize(next.shortDescription));
    lines += count(row.description);
    removed += count(row.description) - count(next.description);
    if (COLUMNS.some((c) => next[c] !== row[c])) {
      before.push(row);
      after.push(next);
    }
  }
  if (mode === '--manquants') {
    const lost = { libelle: new Map(), valeur: new Map() };
    for (const row of rows) for (const m of row.description.matchAll(/^- \*\*(.+?)\*\* : (.*?)\r?$/gm)) {
      if (!(LABELS.get(m[1]) ?? !FRENCH.test(m[1]))) lost.libelle.set(m[1], (lost.libelle.get(m[1]) ?? 0) + 1);
      else if (!value(m[2])) lost.valeur.set(m[2].trim(), (lost.valeur.get(m[2].trim()) ?? 0) + 1);
    }
    for (const [k, map] of Object.entries(lost)) console.log(k.toUpperCase() + '\n' + [...map].sort((a, b) => b[1] - a[1]).slice(0, 130).map(([t, n]) => t.slice(0, 90) + ' (' + n + ')').join('|'));
  }
  console.log(`${rows.length} fiches lues, ${after.length} à modifier ; ${lines} lignes, dont ${removed} retirées (${((100 * removed) / lines).toFixed(1)} %)`);
  if (mode === '--appliquer') {
    const folder = join(here, 'sauvegarde');
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, '.gitignore'), '*\n');
    const backup = join(folder, `fiches-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`);
    writeFileSync(backup, before.map((r) => JSON.stringify(r)).join('\n'));
    console.log(`Sauvegarde : ${backup}`);
    await write(after);
    console.log(`${after.length} fiches mises à jour`);
  } else {
    for (const r of after.slice(0, 2)) console.log(`\n=== ${r.name}\n${r.shortDescription}\n${r.description}`);
  }
}
await db.end();
