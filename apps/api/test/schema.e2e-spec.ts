/**
 * Garanties portées par le schéma PostgreSQL lui-même (index, contraintes),
 * indépendamment des validations de l'API.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/database';
import { getApp } from './helpers';

let prisma: PrismaService;

beforeAll(async () => {
  prisma = (await getApp()).get(PrismaService);
});
afterAll(async () => {
  await (await getApp()).close();
});

async function indexDef(name: string): Promise<string | null> {
  const rows = await prisma.$queryRaw<Array<{ indexdef: string }>>`SELECT indexdef FROM pg_indexes WHERE indexname = ${name}`;
  return rows[0]?.indexdef ?? null;
}

describe('Recherche', () => {
  it('index trigramme de recherche présent', async () => {
    expect(await indexDef('product_translations_search_trgm')).toMatch(/USING gin \("searchText" gin_trgm_ops\)/);
  });
});
