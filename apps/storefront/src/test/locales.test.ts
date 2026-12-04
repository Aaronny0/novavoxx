import fr from '@/locales/fr.json';
import es from '@/locales/es.json';

/** Toutes les clés existent dans les deux langues et aucune valeur n'est vide. */
function flatten(o: unknown, prefix = ''): Record<string, string> {
  return Object.entries(o as Record<string, unknown>).reduce<Record<string, string>>((acc, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') Object.assign(acc, flatten(v, key));
    else acc[key] = String(v);
    return acc;
  }, {});
}

/** Noms d'arguments ICU ({name}, {count, plural, …}) — ignore les branches de pluriel/sélection. */
function icuArguments(msg: string): string[] {
  const out = new Set<string>();
  for (let i = 0; i < msg.length; i++) {
    if (msg[i] !== '{') continue;
    const before = msg.slice(0, i).trimEnd();
    if (/(=\d+|zero|one|two|few|many|other)$/.test(before)) continue;
    const m = /^\{\s*(\w+)\s*[,}]/.exec(msg.slice(i));
    if (m) out.add(m[1]!);
  }
  return [...out].sort();
}

describe('traductions', () => {
  const f = flatten(fr);
  const e = flatten(es);
  it('ont exactement les mêmes clés en FR et en ES', () => {
    expect(Object.keys(f).filter((k) => !(k in e))).toEqual([]);
    expect(Object.keys(e).filter((k) => !(k in f))).toEqual([]);
  });
  it('n’ont aucune valeur vide', () => {
    expect(Object.entries({ ...f, ...e }).filter(([, v]) => !v.trim())).toEqual([]);
  });
  it('extrait correctement les arguments ICU', () => {
    expect(icuArguments('Bonjour {name}')).toEqual(['name']);
    expect(icuArguments('{count, plural, =0 {Aucune} one {# article de {brand}} other {# articles}}')).toEqual(['brand', 'count']);
  });
  it('conservent les mêmes variables ICU entre langues', () => {
    const vars = (s: string) => icuArguments(s);
    const diff = Object.keys(f).filter((k) => JSON.stringify(vars(f[k]!)) !== JSON.stringify(vars(e[k]!)));
    expect(diff).toEqual([]);
  });
});
