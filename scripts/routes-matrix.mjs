#!/usr/bin/env node
/**
 * Génère ROUTES-MATRIX.md : routes de l'API NestJS (contrôleurs) rapprochées des appels du frontend.
 * Analyse statique (expressions régulières) : à relire, pas une preuve d'exécution.
 *   node scripts/routes-matrix.mjs > ROUTES-MATRIX.md
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const walk = (dir, out = []) => {
  for (const f of readdirSync(dir)) {
    if (['node_modules', '.next', 'dist', '.next-e2e'].includes(f)) continue;
    const p = join(dir, f);
    statSync(p).isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
};
const rel = (p) => relative(root, p).replaceAll('\\', '/');

// ── Routes de l'API ─────────────────────────────────────────────────────────
const routes = [];
for (const file of walk(join(root, 'apps/api/src')).filter((f) => f.endsWith('.controller.ts'))) {
  const whole = readFileSync(file, 'utf8');
  // Un fichier peut contenir plusieurs classes @Controller : on les traite chacune.
  const starts = [...whole.matchAll(/@Controller\(/g)].map((m) => m.index);
  for (let ci = 0; ci < starts.length; ci++) {
  const src = whole.slice(Math.max(0, starts[ci] - 300), ci + 1 < starts.length ? starts[ci + 1] - 300 : undefined);
  const classIdx = src.search(/@Controller\(/);
  const prefix = /@Controller\(\s*(?:'([^']*)')?\s*\)/.exec(src)?.[1] ?? '';
  const head = src.slice(Math.max(0, classIdx - 300), classIdx);
  const classPublic = /@Public\(\)/.test(head);
  const classPerm = /@RequirePermissions\(([^)]*)\)/.exec(head)?.[1];
  const re = /((?:\s*@[A-Za-z]+\([^)]*\)\n?)+)\s*(?:async\s+)?([A-Za-z0-9_]+)\s*\(/g;
  const body = src.slice(classIdx);
  let m;
  while ((m = re.exec(body))) {
    const decos = m[1];
    const v = /@(Get|Post|Put|Patch|Delete)\(\s*(?:'([^']*)')?\s*\)/.exec(decos);
    if (!v) continue;
    const path = ('/' + [prefix, v[2] ?? ''].filter(Boolean).join('/')).replace(/\/+/g, '/');
    const perm = /@RequirePermissions\(([^)]*)\)/.exec(decos)?.[1] ?? classPerm;
    const pub = /@Public\(\)/.test(decos) || classPublic;
    const body_ = /@ZBody\((\w+)/.exec(body.slice(m.index, m.index + 600))?.[1] ?? /@ApiZodBody\((\w+)/.exec(decos)?.[1] ?? '';
    const query = /@ZQuery\((\w+)/.exec(body.slice(m.index, m.index + 600))?.[1] ?? '';
    routes.push({ method: v[1].toUpperCase(), path, file: rel(file), handler: m[2], auth: perm ? 'permission' : pub ? 'public' : 'connecté', perm: perm?.replaceAll("'", '') ?? '', input: [body_, query].filter(Boolean).join(' / ') });
  }
  }
}

// ── Appels du frontend ──────────────────────────────────────────────────────
const feFiles = walk(join(root, 'apps/storefront/src')).filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('.test.ts') && !/catalog-snapshot/.test(f));
const calls = []; // { method, path, file }
const callRe = /\b(?:api|apiServer|apiGet|serverApi|apiFetch)\s*(?:<[^>]*(?:<[^>]*>[^>]*)*>)?\(\s*(?:'(GET|POST|PUT|PATCH|DELETE)'\s*,\s*)?([`'])(\/[^`']*)\2/g;
const litRe = /([`'])(\/(?:auth|products|categories|brands|cart|checkout|orders|payments|admin|me|wishlist|reviews|content|search|markets|returns|notifications|analytics|collections|articles|account|users|shipping|promotions|compare)[^`'\s]*)\1/g;
for (const f of feFiles) {
  const s = readFileSync(f, 'utf8');
  let m;
  while ((m = callRe.exec(s))) calls.push({ method: m[1] ?? '?', path: m[3], file: rel(f) });
  while ((m = litRe.exec(s))) calls.push({ method: '?', path: m[2], file: rel(f) });
}
const norm = (p) => p.split('?')[0].replace(/\$\{[^}]*\}/g, ':p').replace(/\/+$/, '') || '/';
const toRe = (p) => new RegExp('^' + p.replace(/:[A-Za-z]+/g, '[^/]+') + '$');
for (const r of routes) {
  const rx = toRe(r.path);
  r.consumers = [...new Set(calls.filter((c) => (c.method === '?' || c.method === r.method) && rx.test(norm(c.path))).map((c) => c.file.replace('apps/storefront/src/', '')))];
}
const apiPaths = routes.map((r) => ({ rx: toRe(r.path), m: r.method }));
const orphans = [...new Map(calls.filter((c) => !apiPaths.some((r) => r.rx.test(norm(c.path)))).map((c) => [c.method + c.path, c])).values()];

// ── Sortie Markdown ─────────────────────────────────────────────────────────
const L = [];
L.push('# Matrice des routes API ⇄ frontend', '', `Générée par \`scripts/routes-matrix.mjs\` le ${new Date().toISOString().slice(0, 10)} (analyse statique). Préfixe global : \`/api/v1\`.`, '');
L.push(`- Routes API détectées : **${routes.length}**`, `- Routes sans consommateur frontend détecté : **${routes.filter((r) => !r.consumers.length).length}** (peuvent être légitimes : webhooks, santé, appelées par e-mail/scripts…)`, `- Appels frontend sans route API correspondante : **${orphans.length}**`, '');
L.push('| Méthode | Route | Handler | Accès | Permission | Entrée (schéma Zod) | Consommateur frontend | État |', '|---|---|---|---|---|---|---|---|');
for (const r of routes.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method))) {
  const cons = r.consumers.length ? r.consumers.slice(0, 3).join(', ') + (r.consumers.length > 3 ? ` (+${r.consumers.length - 3})` : '') : '—';
  L.push(`| ${r.method} | \`${r.path}\` | \`${r.file.split('/').pop().replace('.controller.ts', '')}.${r.handler}\` | ${r.auth} | ${r.perm || ''} | ${r.input} | ${cons} | ${r.consumers.length ? 'consommée' : 'non consommée (à vérifier)'} |`);
}
L.push('', '## Appels frontend sans route correspondante (à vérifier)', '');
if (!orphans.length) L.push('Aucun.');
for (const o of orphans) L.push(`- \`${o.method} ${o.path}\` — ${o.file}`);
L.push('', '## Limites', '', '- Les colonnes *Réponse*, *Tests* et le comportement réel (validation, erreurs, mobile) ne se déduisent pas du code statique : voir AUDIT-COMPLET.md.', '- Les appels construits dynamiquement (concaténation hors gabarit) échappent à l\'analyse.');
console.log(L.join('\n'));
