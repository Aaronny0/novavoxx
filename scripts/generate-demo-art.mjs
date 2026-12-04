/**
 * Génère les visuels de DÉMONSTRATION (SVG) utilisés par les données fictives du seed.
 * Ce ne sont pas des photos produit : à remplacer par de vrais médias (voir QUESTIONS.md).
 * Usage : node scripts/generate-demo-art.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'storefront', 'public', 'demo');
mkdirSync(out, { recursive: true });

const C = { navy: '#101B2D', snow: '#F5F8FC', white: '#FFFFFF', glacier: '#A9DDF5', slate: '#263B55', gold: '#C7A66A', ink: '#202A36', mist: '#E8F4FB', line: '#C3CEDB' };

const svg = (w, h, body, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${bg}${body}</svg>\n`;

const bgLight = (w, h) => `<defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.snow}"/><stop offset="1" stop-color="${C.mist}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#b)"/><ellipse cx="${w / 2}" cy="${h * 0.82}" rx="${w * 0.32}" ry="${h * 0.035}" fill="${C.navy}" opacity=".08"/>`;
const bgDark = (w, h) => `<defs><radialGradient id="b" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="${C.slate}"/><stop offset="1" stop-color="${C.navy}"/></radialGradient></defs><rect width="${w}" height="${h}" fill="url(#b)"/><ellipse cx="${w / 2}" cy="${h * 0.82}" rx="${w * 0.32}" ry="${h * 0.035}" fill="#000" opacity=".25"/>`;

/** Illustrations simplifiées, centrées dans un cadre 800×1000. */
const ART = {
  laptop: (a) => `<g transform="translate(400 560)"><rect x="-230" y="-250" width="460" height="290" rx="14" fill="${C.navy}"/><rect x="-212" y="-232" width="424" height="254" rx="6" fill="${a}"/><path d="M-212 -60 Q0 -150 212 -110 V22 H-212Z" fill="${C.white}" opacity=".18"/><path d="M-280 40 H280 L250 78 H-250Z" fill="${C.line}"/><rect x="-60" y="40" width="120" height="10" rx="5" fill="${C.slate}" opacity=".35"/></g>`,
  monitor: (a) => `<g transform="translate(400 520)"><rect x="-260" y="-240" width="520" height="320" rx="12" fill="${C.navy}"/><rect x="-244" y="-224" width="488" height="275" rx="4" fill="${a}"/><circle cx="120" cy="-120" r="70" fill="${C.white}" opacity=".25"/><rect x="-18" y="80" width="36" height="110" fill="${C.slate}"/><rect x="-120" y="186" width="240" height="18" rx="9" fill="${C.slate}"/></g>`,
  keyboard: (a) => `<g transform="translate(400 540)"><rect x="-300" y="-110" width="600" height="220" rx="22" fill="${C.navy}"/>${Array.from({ length: 4 }, (_, r) => Array.from({ length: 12 }, (_, c) => `<rect x="${-272 + c * 46}" y="${-86 + r * 46}" width="38" height="38" rx="7" fill="${r === 3 && c > 3 && c < 8 ? a : C.slate}"/>`).join('')).join('')}</g>`,
  mouse: (a) => `<g transform="translate(400 520)"><path d="M0 -230 C140 -230 170 -60 170 40 C170 170 90 230 0 230 C-90 230 -170 170 -170 40 C-170 -60 -140 -230 0 -230Z" fill="${C.navy}"/><path d="M0 -230 V-70" stroke="${a}" stroke-width="6"/><rect x="-14" y="-170" width="28" height="60" rx="14" fill="${a}"/><path d="M-120 60 Q0 160 120 60" stroke="${C.white}" stroke-opacity=".15" stroke-width="10" fill="none"/></g>`,
  phone: (a) => `<g transform="translate(400 520)"><rect x="-150" y="-310" width="300" height="600" rx="46" fill="${C.navy}"/><rect x="-132" y="-292" width="264" height="564" rx="34" fill="${a}"/><rect x="-40" y="-280" width="80" height="20" rx="10" fill="${C.navy}"/><path d="M-132 40 Q0 -80 132 -20 V230 Q132 272 92 272 H-92 Q-132 272 -132 232Z" fill="${C.white}" opacity=".2"/></g>`,
  charger: (a) => `<g transform="translate(400 520)"><rect x="-110" y="-150" width="220" height="230" rx="40" fill="${C.white}" stroke="${C.line}" stroke-width="6"/><rect x="-36" y="-40" width="72" height="16" rx="8" fill="${a}"/><path d="M0 80 C0 180 -160 160 -180 260" stroke="${C.navy}" stroke-width="16" fill="none" stroke-linecap="round"/><rect x="-60" y="-220" width="20" height="70" rx="6" fill="${C.slate}"/><rect x="40" y="-220" width="20" height="70" rx="6" fill="${C.slate}"/></g>`,
  headphones: (a) => `<g transform="translate(400 540)"><path d="M-200 40 V-40 A200 200 0 0 1 200 -40 V40" stroke="${C.navy}" stroke-width="34" fill="none" stroke-linecap="round"/><rect x="-250" y="-10" width="110" height="200" rx="46" fill="${C.navy}"/><rect x="140" y="-10" width="110" height="200" rx="46" fill="${C.navy}"/><rect x="-230" y="20" width="70" height="140" rx="30" fill="${a}"/><rect x="160" y="20" width="70" height="140" rx="30" fill="${a}"/></g>`,
  speaker: (a) => `<g transform="translate(400 520)"><rect x="-150" y="-260" width="300" height="480" rx="150" fill="${C.navy}"/><circle cy="-40" r="104" fill="${C.slate}"/><circle cy="-40" r="64" fill="${a}"/><circle cy="-40" r="18" fill="${C.navy}"/><circle cy="140" r="34" fill="${C.slate}"/></g>`,
  coat: (a) => `<g transform="translate(400 500)"><path d="M-110 -300 L-230 -240 L-280 220 L-170 240 L-150 -40 L-140 330 H140 L150 -40 L170 240 L280 220 L230 -240 L110 -300 Q0 -230 -110 -300Z" fill="${a}"/><path d="M-110 -300 Q0 -200 110 -300 L60 -140 H-60Z" fill="${C.navy}" opacity=".35"/><path d="M0 -180 V330" stroke="${C.navy}" stroke-opacity=".35" stroke-width="6"/>${[-80, 0, 80, 160].map((y) => `<path d="M-140 ${y} H140" stroke="${C.navy}" stroke-opacity=".12" stroke-width="6"/>`).join('')}</g>`,
  sweater: (a) => `<g transform="translate(400 520)"><path d="M-90 -260 L-240 -190 L-290 160 L-190 180 L-160 -60 L-160 260 H160 L160 -60 L190 180 L290 160 L240 -190 L90 -260 Q0 -200 -90 -260Z" fill="${a}"/><path d="M-90 -260 Q0 -180 90 -260" stroke="${C.navy}" stroke-opacity=".3" stroke-width="16" fill="none"/>${[-120, -60, 0, 60, 120, 180].map((y) => `<path d="M-160 ${y} H160" stroke="${C.white}" stroke-opacity=".18" stroke-width="5" stroke-dasharray="10 12"/>`).join('')}</g>`,
  boot: (a) => `<g transform="translate(400 540)"><path d="M-140 -300 H40 V40 L230 90 Q270 100 270 150 V200 H-160 Q-170 200 -170 180 Z" fill="${a}"/><rect x="-175" y="190" width="450" height="40" rx="12" fill="${C.navy}"/><path d="M-140 -300 H40" stroke="${C.navy}" stroke-width="22"/>${[-200, -130, -60].map((y) => `<path d="M-120 ${y} H20" stroke="${C.navy}" stroke-opacity=".35" stroke-width="8"/>`).join('')}</g>`,
  vase: (a) => `<g transform="translate(400 520)"><path d="M-70 -290 H70 V-230 Q170 -140 170 40 Q170 270 0 290 Q-170 270 -170 40 Q-170 -140 -70 -230Z" fill="${a}"/><path d="M-120 -40 Q0 40 120 -40" stroke="${C.white}" stroke-opacity=".35" stroke-width="10" fill="none"/><path d="M-20 -290 C-40 -380 -100 -420 -140 -440 M10 -290 C30 -400 90 -430 120 -460" stroke="${C.slate}" stroke-width="8" fill="none"/></g>`,
  lamp: (a) => `<g transform="translate(400 520)"><path d="M-190 -140 L-110 -320 H110 L190 -140Z" fill="${a}"/><rect x="-10" y="-140" width="20" height="340" fill="${C.navy}"/><ellipse cy="210" rx="140" ry="28" fill="${C.navy}"/><ellipse cy="-140" rx="190" ry="20" fill="${C.gold}" opacity=".55"/></g>`,
  kettle: (a) => `<g transform="translate(400 540)"><path d="M-180 220 L-150 -120 Q-140 -200 0 -200 Q140 -200 150 -120 L180 220Z" fill="${a}"/><path d="M150 -80 Q300 -60 230 120" stroke="${C.navy}" stroke-width="28" fill="none" stroke-linecap="round"/><path d="M-160 -40 L-260 -150" stroke="${a}" stroke-width="40" stroke-linecap="round"/><rect x="-60" y="-240" width="120" height="40" rx="14" fill="${C.navy}"/><rect x="-200" y="210" width="400" height="30" rx="12" fill="${C.navy}"/></g>`,
  pan: (a) => `<g transform="translate(400 540)"><ellipse cx="-60" rx="230" ry="80" fill="${C.navy}"/><ellipse cx="-60" cy="-10" rx="200" ry="62" fill="${a}"/><rect x="150" y="-24" width="230" height="40" rx="20" fill="${C.slate}" transform="rotate(-8 150 0)"/></g>`,
  bottle: (a) => `<g transform="translate(400 520)"><rect x="-60" y="-330" width="120" height="70" rx="18" fill="${C.navy}"/><path d="M-70 -260 H70 Q110 -240 110 -180 V280 Q110 320 70 320 H-70 Q-110 320 -110 280 V-180 Q-110 -240 -70 -260Z" fill="${a}"/><rect x="-110" y="-40" width="220" height="90" fill="${C.navy}" opacity=".25"/><path d="M-70 -200 V240" stroke="${C.white}" stroke-opacity=".3" stroke-width="12" stroke-linecap="round"/></g>`,
  jar: (a) => `<g transform="translate(400 540)"><rect x="-150" y="-230" width="300" height="70" rx="16" fill="${C.gold}"/><rect x="-170" y="-170" width="340" height="360" rx="70" fill="${a}"/><rect x="-110" y="-60" width="220" height="120" rx="10" fill="${C.white}" opacity=".7"/><path d="M-70 0 H70" stroke="${C.navy}" stroke-width="10"/></g>`,
  ski: (a) => `<g transform="translate(400 520) rotate(-18)"><rect x="-70" y="-380" width="60" height="760" rx="30" fill="${a}"/><rect x="20" y="-380" width="60" height="760" rx="30" fill="${C.navy}"/><rect x="-80" y="-30" width="170" height="70" rx="12" fill="${C.slate}"/><path d="M-60 -360 Q-40 -400 -20 -360" stroke="${C.white}" stroke-width="6" fill="none"/></g>`,
};

const ACCENTS = [C.glacier, C.gold, C.slate];
const files = [];
Object.entries(ART).forEach(([name, draw], i) => {
  const accent = ACCENTS[i % ACCENTS.length];
  files.push([`${name}-1.svg`, svg(800, 1000, draw(accent === C.slate ? C.glacier : accent), bgLight(800, 1000))]);
  files.push([`${name}-2.svg`, svg(800, 1000, `<g transform="translate(400 500) scale(.86) translate(-400 -500)">${draw(C.glacier)}</g>`, bgDark(800, 1000))]);
});

const CATEGORY_ART = { electronics: 'laptop', fashion: 'coat', home: 'vase', beauty: 'jar', sports: 'ski' };
for (const [code, art] of Object.entries(CATEGORY_ART)) {
  files.push([`category-${code}.svg`, svg(800, 640, `<g transform="translate(0 -160) scale(1)">${ART[art](C.gold)}</g>`, bgLight(800, 640))]);
}

const flakes = (n, w, h, seed) => {
  let s = seed;
  const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  return Array.from({ length: n }, () => `<circle cx="${(r() * w).toFixed(0)}" cy="${(r() * h).toFixed(0)}" r="${(1 + r() * 2.4).toFixed(1)}" fill="${C.white}" opacity="${(0.15 + r() * 0.5).toFixed(2)}"/>`).join('');
};
const heroBg = `<defs><linearGradient id="h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${C.navy}"/><stop offset=".6" stop-color="${C.slate}"/><stop offset="1" stop-color="#3d5a7c"/></linearGradient></defs><rect width="1920" height="800" fill="url(#h)"/>`;
files.push([
  'hero-winter.svg',
  svg(1920, 800, `<path d="M900 800 L1250 330 L1420 520 L1560 380 L1920 760 V800Z" fill="${C.glacier}" opacity=".35"/><path d="M1100 800 L1420 420 L1650 640 L1760 540 L1920 700 V800Z" fill="${C.snow}" opacity=".9"/><path d="M1250 330 L1310 410 L1270 400 L1230 440 L1200 400Z" fill="${C.white}"/><circle cx="1560" cy="190" r="70" fill="${C.gold}" opacity=".75"/>${flakes(90, 1920, 800, 7)}`, heroBg),
]);
files.push([
  'hero-tech.svg',
  svg(1920, 800, `<g transform="translate(1420 470) scale(1.05)">${ART.laptop(C.glacier).replace('translate(400 560)', 'translate(0 0)')}</g><g transform="translate(1100 380) scale(.5)">${ART.phone(C.gold).replace('translate(400 520)', 'translate(0 0)')}</g><g transform="translate(1740 300) scale(.42)">${ART.headphones(C.glacier).replace('translate(400 540)', 'translate(0 0)')}</g>${flakes(40, 1920, 800, 3)}`, heroBg),
]);

for (const [name, content] of files) writeFileSync(join(out, name), content);
writeFileSync(join(out, 'README.md'), '# Visuels de démonstration\n\nGénérés par `scripts/generate-demo-art.mjs`. Illustrations fictives pour les données `isDemo` — à remplacer par de vrais médias produits.\n');
console.log(`${files.length} visuels générés dans ${out}`);
