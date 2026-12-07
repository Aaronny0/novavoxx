import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database';
import { AppError, NotFound } from '../../common/errors';
import { ProductsService } from '../catalog/products.service';
import type { PricingContext } from '../pricing/pricing.service';

const MAX_LISTS = 20;

@Injectable()
export class WishlistService {
  constructor(private readonly prisma: PrismaService, private readonly products: ProductsService) {}

  private async defaultList(userId: string) {
    const found = await this.prisma.wishlistList.findFirst({ where: { userId, isDefault: true } });
    if (found) return found;
    try {
      return await this.prisma.wishlistList.create({ data: { userId, name: 'Favoris', isDefault: true } });
    } catch (e) {
      // Une requête concurrente vient de créer la liste par défaut (index unique partiel) : on la relit.
      if ((e as { code?: string }).code === 'P2002') return this.prisma.wishlistList.findFirstOrThrow({ where: { userId, isDefault: true } });
      throw e;
    }
  }

  private async ownList(userId: string, listId: string) {
    const l = await this.prisma.wishlistList.findFirst({ where: { id: listId, userId } });
    if (!l) throw NotFound('wishlist');
    return l;
  }

  private async minPrice(productId: string) {
    const v = await this.prisma.productVariant.aggregate({ where: { productId, status: 'PUBLISHED' }, _min: { priceAmount: true } });
    return v._min.priceAmount ?? 0;
  }

  async lists(userId: string, ctx: PricingContext) {
    await this.defaultList(userId);
    const lists = await this.prisma.wishlistList.findMany({ where: { userId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }], include: { items: { orderBy: { addedAt: 'desc' } } } });
    const allIds = [...new Set(lists.flatMap((l) => l.items.map((i) => i.productId)))];
    const cards = new Map((await this.products.cardsByIds(allIds, ctx)).map((c) => [c.id, c]));
    const current = new Map(await Promise.all(allIds.map(async (id) => [id, await this.minPrice(id)] as const)));
    return lists.map((l) => ({
      id: l.id,
      name: l.name,
      isDefault: l.isDefault,
      items: l.items.map((i) => {
        const card = cards.get(i.productId);
        const now = current.get(i.productId) ?? i.priceAtAdd;
        return {
          productId: i.productId,
          addedAt: i.addedAt,
          // Variation du prix catalogue de base depuis l'ajout (hors promotions temporaires).
          priceChange: now === i.priceAtAdd ? 0 : now - i.priceAtAdd,
          priceChangePercent: i.priceAtAdd ? Math.round(((now - i.priceAtAdd) / i.priceAtAdd) * 100) : 0,
          product: card ?? null,
          unavailable: !card || card.availability === 'out_of_stock',
        };
      }),
    }));
  }

  async productIds(userId: string) {
    const rows = await this.prisma.wishlistItem.findMany({ where: { list: { userId } }, select: { productId: true } });
    return [...new Set(rows.map((r) => r.productId))];
  }

  async createList(userId: string, name: string) {
    if ((await this.prisma.wishlistList.count({ where: { userId } })) >= MAX_LISTS) throw new AppError('wishlist.too_many_lists', 'Nombre maximal de listes atteint', 422);
    return this.prisma.wishlistList.create({ data: { userId, name } });
  }

  async renameList(userId: string, listId: string, name: string) {
    await this.ownList(userId, listId);
    return this.prisma.wishlistList.update({ where: { id: listId }, data: { name } });
  }

  async deleteList(userId: string, listId: string) {
    const l = await this.ownList(userId, listId);
    if (l.isDefault) throw new AppError('wishlist.default_list', 'La liste principale ne peut pas être supprimée', 422);
    await this.prisma.wishlistList.delete({ where: { id: listId } });
  }

  async add(userId: string, productId: string, listId?: string) {
    const product = await this.prisma.product.findFirst({ where: { id: productId, status: 'PUBLISHED' }, select: { id: true } });
    if (!product) throw NotFound('product');
    const list = listId ? await this.ownList(userId, listId) : await this.defaultList(userId);
    await this.prisma.wishlistItem.upsert({
      where: { listId_productId: { listId: list.id, productId } },
      create: { listId: list.id, productId, priceAtAdd: await this.minPrice(productId) },
      update: {},
    });
  }

  async remove(userId: string, productId: string, listId?: string) {
    await this.prisma.wishlistItem.deleteMany({ where: { productId, list: { userId, ...(listId ? { id: listId } : {}) } } });
  }

  async move(userId: string, productId: string, fromListId: string, toListId: string) {
    await this.ownList(userId, fromListId);
    await this.ownList(userId, toListId);
    const item = await this.prisma.wishlistItem.findUnique({ where: { listId_productId: { listId: fromListId, productId } } });
    if (!item) throw NotFound('wishlist_item');
    await this.prisma.$transaction([
      this.prisma.wishlistItem.deleteMany({ where: { listId: toListId, productId } }),
      this.prisma.wishlistItem.update({ where: { id: item.id }, data: { listId: toListId } }),
    ]);
  }

  /** Fusion des favoris locaux d'un visiteur dans la liste principale, sans doublons. */
  async mergeGuest(userId: string, productIds: string[]) {
    if (productIds.length === 0) return 0;
    const list = await this.defaultList(userId);
    const existing = new Set(await this.productIds(userId));
    const valid = await this.prisma.product.findMany({ where: { id: { in: productIds }, status: 'PUBLISHED' }, select: { id: true } });
    let added = 0;
    for (const { id } of valid) {
      if (existing.has(id)) continue;
      await this.prisma.wishlistItem.create({ data: { listId: list.id, productId: id, priceAtAdd: await this.minPrice(id) } });
      added++;
    }
    return added;
  }
}
