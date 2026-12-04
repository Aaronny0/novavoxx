import { normalizeSearchText } from '@novavox/shared';
import type { Tx } from '../../database';
import { PrismaService } from '../../database';

/**
 * Recalcule le texte de recherche normalisé de chaque traduction d'un produit :
 * nom + marque + référence + SKU + catégories (toutes langues) + description courte.
 */
export async function rebuildSearchText(db: PrismaService | Tx, productId: string) {
  const p = await db.product.findUnique({
    where: { id: productId },
    include: {
      translations: true,
      brand: true,
      variants: { select: { sku: true } },
      category: { include: { translations: true, parent: { include: { translations: true } } } },
    },
  });
  if (!p) return;
  const categoryNames = [
    ...p.category.translations.map((t) => t.name),
    ...(p.category.parent?.translations.map((t) => t.name) ?? []),
  ];
  for (const t of p.translations) {
    const text = normalizeSearchText(
      [t.name, p.brand?.name, p.reference, ...p.variants.map((v) => v.sku), ...categoryNames, t.shortDescription ?? ''].join(' '),
    );
    await db.productTranslation.update({ where: { productId_locale: { productId, locale: t.locale } }, data: { searchText: text } });
  }
}
