// Publie dans la boutique LOCALE les brouillons des collectes qui passent les contrôles de publication du back-office :
// traductions fr et es, au moins une variante publiée, aucun prix à zéro, au moins une photo, catégorie active.
//   node --env-file=.env scripts/publier-collectes.mjs --dry-run
//   node --env-file=.env scripts/publier-collectes.mjs
import { openLocalDb } from './lib/import-catalog.mjs';

const dry = process.argv.includes('--dry-run');
const db = await openLocalDb({ readOnly: dry });

const publishable = `
  p.reference ~ '^(BS|GC|TP)-' and p.status = 'DRAFT'
  and (select count(*) from product_translations t where t."productId" = p.id and t.locale in ('fr','es')) = 2
  and exists (select 1 from product_variants v where v."productId" = p.id and v.status = 'PUBLISHED')
  and not exists (select 1 from product_variants v where v."productId" = p.id and v.status = 'PUBLISHED' and v."priceAmount" <= 0)
  and exists (select 1 from product_images i where i."productId" = p.id)
  and exists (select 1 from categories c where c.id = p."categoryId" and c.status = 'ACTIVE')`;

const bySource = async (where) => (await db.query(`select split_part(p.reference,'-',1) source, count(*)::int n from products p where ${where} group by 1 order by 1`)).rows;

console.log('Publiables :', await bySource(publishable));
if (!dry) {
  const { rowCount } = await db.query(`update products p set status = 'PUBLISHED', "publishedAt" = now(), "updatedAt" = now() where ${publishable}`);
  console.log(`Publiés : ${rowCount}`);
}
console.log('Restés en brouillon :', await bySource(`p.reference ~ '^(BS|GC|TP)-' and p.status = 'DRAFT'`));
await db.end();
