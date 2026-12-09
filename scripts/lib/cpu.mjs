// Détection du processeur d'un ordinateur à partir d'une fiche Amazon.es (titre, caractéristiques, puces).
// Utilisé en complément de l'expression historique d'enrich-amazon-es.mjs, pour les noms qu'elle ne connaît pas
// (Apple « chip M5 », Intel Core 5 120U, Core m3-6Y30, R7 5825U, Celeron J4125, N100, Snapdragon C…).

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
const NOT_MULTICORE = '(?<!(?:octa|quad|hexa|dual|deca|single)[\\s-]?)';

const RULES = [
  // Apple Silicon : « chip M5 Pro », « Apple M4 », ou « M5 MAX » dans un titre de MacBook.
  [/\b(?:Apple\s*|chip\s*)M([1-9])(?:\s+(Pro|Max|Ultra))?\b/i, (m) => `Apple M${m[1]}${m[2] ? ' ' + cap(m[2]) : ''}`],
  [/\bM([1-9])\s+(Pro|Max|Ultra)\b/i, (m, text) => (/macbook|apple|imac/i.test(text) ? `Apple M${m[1]} ${cap(m[2])}` : null)],
  [/\bApple\s*(A\d{2}(?:\s*(?:Pro|Bionic))?)/i, (m) => `Apple ${m[1]}`],
  // Intel
  [/\bCore\s*Ultra\s*(X?\d{1,2})(?:[\s-]+(\d{3}[A-Z]{0,2}))?/i, (m) => `Intel Core Ultra ${m[1].toUpperCase()}${m[2] ? ' ' + m[2].toUpperCase() : ''}`],
  [/\b(?:Intel\s*)?Core\s*(i[3579])(?:[\s-]*(\d{4,5}[A-Z]{0,2}|\dY\d{2}))?\b/i, (m) => `Intel Core ${m[1].toLowerCase()}${m[2] ? ' ' + m[2].toUpperCase() : ''}`],
  [/\b(i[3579])[\s-]+(\d{4,5}[A-Z]{0,2}|\dY\d{2})\b/i, (m) => `Intel Core ${m[1].toLowerCase()} ${m[2].toUpperCase()}`],
  [/\b(?:Core\s*)?m3[\s-]*(\d{4}Y|\dY\d{2})\b/i, (m) => `Intel Core m3 ${m[1].toUpperCase()}`],
  [/\bCore\s*(8100Y)\b/i, (m) => `Intel Core m3 ${m[1]}`],
  [/\bIntel\s*(?:Core\s*)?3\s*N(\d{3})\b/i, (m) => `Intel Core 3 N${m[1]}`],
  [new RegExp(`\\b${NOT_MULTICORE}(?:Intel\\s*)?Core\\s*([3579])(?:[\\s-]+(\\d{3}[A-Z]{0,2}))?\\b`, 'i'), (m) => `Intel Core ${m[1]}${m[2] ? ' ' + m[2].toUpperCase() : ''}`],
  [/\bPentium\s*(?:(Gold|Silver)\s*)?(\d{4}[A-Z]?)?/i, (m) => `Intel Pentium${m[1] ? ' ' + cap(m[1]) : ''}${m[2] ? ' ' + m[2].toUpperCase() : ''}`],
  [/\b(4425Y)\b/, (m) => `Intel Pentium Gold ${m[1]}`],
  [/\bCeleron\s*([NJ]?\d{4})/i, (m) => `Intel Celeron ${m[1].toUpperCase()}`],
  [/\b(N[45]\d{3})\b/, (m) => `Intel Celeron ${m[1]}`],
  [/\b(N\d{2,3})\b/, (m) => `Intel ${m[1]}`],
  // AMD
  [/\bRyzen\s*(Z\d(?:\s*(?:Go|Extreme))?)/i, (m) => `AMD Ryzen ${m[1].replace(/\s+/g, ' ')}`],
  [/\bRyzen\s*(AI\s*)?([3579])(?:\s*(PRO))?(?:\s*(\d{3,4}[A-Z]{0,2}))?/i, (m) => `AMD Ryzen ${m[1] ? 'AI ' : ''}${m[2]}${m[3] ? ' PRO' : ''}${m[4] ? ' ' + m[4].toUpperCase() : ''}`],
  [/\bR([3579])[\s-]+(\d{4}[A-Z]{0,2})\b/, (m) => `AMD Ryzen ${m[1]} ${m[2].toUpperCase()}`],
  // ARM
  [/\bSnapdragon\s*(X\s*(?:Plus|Elite)|X|[A-Z]\d?\b)?/i, (m) => `Qualcomm Snapdragon${m[1] ? ' ' + m[1].replace(/\s+/g, ' ') : ''}`],
  [/\bMediaTek(?:\s+((?:Kompanio|Helio|Dimensity)\s*\w+))?/i, (m) => `MediaTek${m[1] ? ' ' + m[1] : ''}`],
];

function scan(text, context) {
  for (const [re, fmt] of RULES) {
    const m = re.exec(text);
    if (!m) continue;
    const v = fmt(m, context);
    if (v) return v.replace(/\s+/g, ' ').trim();
  }
  return null;
}

const specValue = (specs, re) => (specs.find((s) => re.test(s.libelle ?? ''))?.valeur ?? '').trim();

/** Processeur détecté, ou null. Titre d'abord ; une caractéristique qui précise le même processeur l'emporte. */
export function cpuOf({ title = '', specs = [], bullets = [] }) {
  const model = specValue(specs, /modelo\s*(?:de\s*)?cpu|cpu\s*model/i);
  const type = specValue(specs, /^tipo de procesador$/i);
  const context = [title, model, type, ...bullets].join(' \n ');
  const fromTitle = scan(title, context);
  const fromSpecs = [model, `${type} ${model}`, type].map((s) => (s.trim() ? scan(s, context) : null)).find(Boolean) ?? null;
  if (fromTitle && fromSpecs && fromSpecs.startsWith(fromTitle) && fromSpecs.length > fromTitle.length) return fromSpecs;
  if (fromTitle) return fromTitle;
  if (fromSpecs) return fromSpecs;
  return scan(bullets.join(' \n '), context);
}
