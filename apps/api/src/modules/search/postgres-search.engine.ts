import { Injectable } from '@nestjs/common';
import { normalizeSearchText } from '@novavox/shared';
import { PrismaService, Prisma } from '../../database';
import type { SearchEngine, SearchHit } from './search.engine';

/** Mots de liaison : ils ne décrivent aucun produit. */
const FILLER_WORDS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'para', 'con', 'en', 'y']);
/** Mots qui demandent un petit prix : ils trient les résultats au lieu de les filtrer. */
const CHEAP_WORDS = new Set(['barato', 'barata', 'baratos', 'baratas', 'economico', 'economica', 'economicos', 'economicas']);

/** Garde les mots utiles d'une phrase, au singulier (« auriculares rojos baratos » → « auriculare rojo », petit prix). */
function parsePhrase(term: string): { term: string; cheap: boolean } {
  const words = term.split(' ');
  if (words.length < 2) return { term, cheap: false };
  const kept = words.filter((w) => !FILLER_WORDS.has(w) && !CHEAP_WORDS.has(w)).map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w));
  return { term: kept.join(' ') || term, cheap: words.some((w) => CHEAP_WORDS.has(w)) };
}

@Injectable()
export class PostgresSearchEngine implements SearchEngine {
  private synonyms: { at: number; groups: string[][] } | null = null;
  constructor(private readonly prisma: PrismaService) {}

  invalidateSynonyms() {
    this.synonyms = null;
  }

  private async synonymGroups() {
    if (this.synonyms && Date.now() - this.synonyms.at < 60_000) return this.synonyms.groups;
    const rows = await this.prisma.searchSynonym.findMany();
    this.synonyms = { at: Date.now(), groups: rows.map((r) => r.terms.map(normalizeSearchText)) };
    return this.synonyms.groups;
  }

  /** Variantes de la requête par substitution de synonymes administrables (FR/ES/EN confondus). */
  async expand(q: string): Promise<string[]> {
    const base = normalizeSearchText(q);
    const out = new Set([base]);
    for (const group of await this.synonymGroups()) {
      for (const term of group) {
        if (term && (` ${base} `).includes(` ${term} `)) {
          for (const alt of group) if (alt !== term) out.add((` ${base} `).replace(` ${term} `, ` ${alt} `).trim());
        }
      }
    }
    return [...out].slice(0, 6);
  }

  /**
   * D'abord les produits qui contiennent tous les mots saisis ; la recherche approchée
   * (fautes de frappe) ne sert que s'il n'y en a aucun. Les deux passent par l'index trigramme.
   */
  async search(query: string, opts: { limit: number; threshold?: number }): Promise<SearchHit[]> {
    // `normalizeSearchText` ne laisse que [a-z0-9 ] : aucun caractère spécial de LIKE à échapper.
    const variants = (await this.expand(query)).filter((v) => v.length >= 2);
    if (variants.length === 0) return [];
    const phrases = variants.map(parsePhrase);
    const exact = await this.exactSearch([...new Set(phrases.map((p) => p.term))], opts.limit, phrases[0]!.cheap);
    if (exact.length) return exact;
    const corrected = await this.fixBrandTypos(variants[0]!);
    if (corrected) {
      const found = await this.exactSearch([corrected], opts.limit);
      if (found.length) return found;
    }
    return this.fuzzySearch(variants, opts.limit, opts.threshold ?? 0.4);
  }

  /** Marques mal tapées par inversion de deux lettres voisines (« samsnug »), que les trigrammes ratent. */
  private async fixBrandTypos(term: string): Promise<string | null> {
    const brands = new Set((await this.prisma.brand.findMany({ where: { status: 'ACTIVE' }, select: { name: true } })).map((b) => normalizeSearchText(b.name)));
    const words = term.split(' ').map((w) => {
      for (let i = 0; i < w.length - 1; i++) {
        const swapped = w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2);
        if (w.length >= 4 && brands.has(swapped)) return swapped;
      }
      return w;
    });
    const out = words.join(' ');
    return out === term ? null : out;
  }

  private async exactSearch(variants: string[], limit: number, cheap = false): Promise<SearchHit[]> {
    const allWords = (term: string, column: Prisma.Sql) => Prisma.join(term.split(' ').map((w) => Prisma.sql`${column} LIKE ${`%${w}%`}`), ' AND ');
    const text = Prisma.sql`pt."searchText"`;
    // `searchText` commence par le nom du produit : un mot trouvé là compte plus que dans la description.
    const name = Prisma.sql`left(pt."searchText", length(pt.name))`;
    const scores = variants.map((term, i) => {
      // La saisie elle-même passe devant ses synonymes.
      const penalty = i === 0 ? 0 : 0.2;
      return Prisma.sql`CASE
        WHEN lower(p.reference) = ${term} THEN 6.0
        WHEN ' ' || ${name} || ' ' LIKE ${`% ${term} %`} THEN 4.0
        WHEN ' ' || ${name} LIKE ${`% ${term}%`} THEN 3.0
        WHEN ${allWords(term, name)} THEN 2.0
        WHEN ${name} LIKE ${`%${term.split(' ')[0]}%`} AND ${allWords(term, text)} THEN 1.5
        WHEN ${allWords(term, text)} THEN 1.0
        ELSE 0 END - ${penalty}::float`;
    });
    const where = Prisma.join(variants.map((term) => Prisma.sql`(${allWords(term, text)})`), ' OR ');
    const price = Prisma.sql`(SELECT max(v."priceAmount") FROM product_variants v WHERE v."productId" = p.id)`;
    const tieBreak = cheap ? Prisma.sql`${price} ASC` : Prisma.sql`p."salesCount" DESC, ${price} DESC NULLS LAST`;
    const rows = await this.prisma.$queryRaw<{ id: string; score: number }[]>(Prisma.sql`
      SELECT p.id, MAX(GREATEST(${Prisma.join(scores)}))::float AS score
      FROM product_translations pt
      JOIN products p ON p.id = pt."productId"
      WHERE p.status = 'PUBLISHED' AND (${where})
      GROUP BY p.id
      ORDER BY score DESC, ${tieBreak}, p.id
      LIMIT ${limit}
    `);
    return rows.map((r) => ({ productId: r.id, score: Number(r.score) }));
  }

  private async fuzzySearch(variants: string[], limit: number, threshold: number): Promise<SearchHit[]> {
    const where = Prisma.join(variants.map((term) => Prisma.sql`${term} <<% pt."searchText"`), ' OR ');
    const scores = variants.map((term) => Prisma.sql`strict_word_similarity(${term}, pt."searchText")`);
    // Comparaison mot à mot : sinon des bouts de mots voisins suffisent à faire un résultat.
    // L'opérateur `<<%` (indexé) lit son seuil dans un réglage, limité ici à la transaction.
    const [, rows] = await this.prisma.$transaction([
      this.prisma.$executeRaw`SELECT set_config('pg_trgm.strict_word_similarity_threshold', ${String(threshold)}, true)`,
      this.prisma.$queryRaw<{ id: string; score: number }[]>(Prisma.sql`
        SELECT p.id, MAX(GREATEST(${Prisma.join(scores)}))::float AS score
        FROM product_translations pt
        JOIN products p ON p.id = pt."productId"
        WHERE p.status = 'PUBLISHED' AND (${where})
        GROUP BY p.id
        ORDER BY score DESC, p."salesCount" DESC, p.id
        LIMIT ${limit}
      `),
    ]);
    return rows.map((r) => ({ productId: r.id, score: Number(r.score) }));
  }

  async index(_productId: string) {
    /* L'index trigramme est maintenu par PostgreSQL. */
  }
}
