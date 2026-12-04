import { Injectable } from '@nestjs/common';
import { normalizeSearchText } from '@novavox/shared';
import { PrismaService, Prisma } from '../../database';
import type { SearchEngine, SearchHit } from './search.engine';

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

  async search(query: string, opts: { limit: number; threshold?: number }): Promise<SearchHit[]> {
    const variants = (await this.expand(query)).filter((v) => v.length >= 2);
    if (variants.length === 0) return [];
    const threshold = opts.threshold ?? 0.6;
    const rows = await this.prisma.$queryRaw<{ id: string; score: number }[]>(Prisma.sql`
      WITH q AS (SELECT unnest(${variants}::text[]) AS term)
      SELECT p.id, MAX(
        GREATEST(
          word_similarity(q.term, pt."searchText"),
          CASE WHEN pt."searchText" LIKE '%' || q.term || '%' THEN 1.0 ELSE 0 END,
          CASE WHEN lower(p.reference) = q.term THEN 2.0 ELSE 0 END
        )
      )::float AS score
      FROM product_translations pt
      JOIN products p ON p.id = pt."productId"
      CROSS JOIN q
      WHERE p.status = 'PUBLISHED'
        AND (word_similarity(q.term, pt."searchText") >= ${threshold}
             OR pt."searchText" LIKE '%' || q.term || '%'
             OR lower(p.reference) = q.term)
      GROUP BY p.id
      ORDER BY score DESC, p.id
      LIMIT ${opts.limit}
    `);
    return rows.map((r) => ({ productId: r.id, score: Number(r.score) }));
  }

  async index(_productId: string) {
    /* L'index trigramme est maintenu par PostgreSQL. */
  }
}
