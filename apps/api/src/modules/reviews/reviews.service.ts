import { Injectable } from '@nestjs/common';
import { PrismaService, type Tx } from '../../database';
import { AppError, NotFound } from '../../common/errors';
import { paginate } from '../../common/pagination';
import { SOLD_STATUSES } from '../orders/order-status';

const SPAM = /(https?:\/\/|www\.)\S+/gi;

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Recalcule note moyenne et nombre d'avis publiés (source : avis approuvés uniquement). */
  async recompute(tx: Tx | PrismaService, productId: string) {
    const agg = await tx.review.aggregate({ where: { productId, status: 'APPROVED' }, _avg: { rating: true }, _count: { _all: true } });
    await tx.product.update({ where: { id: productId }, data: { ratingAverage: agg._avg.rating ?? 0, ratingCount: agg._count._all } });
  }

  async list(productId: string, q: { page: number; pageSize: number; sort: string; rating?: number }) {
    const where = { productId, status: 'APPROVED' as const, ...(q.rating ? { rating: q.rating } : {}) };
    const orderBy = q.sort === 'rating_desc' ? [{ rating: 'desc' as const }, { createdAt: 'desc' as const }] : q.sort === 'rating_asc' ? [{ rating: 'asc' as const }, { createdAt: 'desc' as const }] : [{ createdAt: 'desc' as const }];
    const [rows, total] = await Promise.all([
      this.prisma.review.findMany({ where, orderBy, skip: (q.page - 1) * q.pageSize, take: q.pageSize, include: { user: { select: { firstName: true, lastName: true } }, images: true } }),
      this.prisma.review.count({ where }),
    ]);
    const items = rows.map((r) => ({
      id: r.id, rating: r.rating, title: r.title, comment: r.comment, locale: r.locale, isVerified: r.isVerified,
      author: `${r.user.firstName} ${r.user.lastName.slice(0, 1)}.`, createdAt: r.createdAt, images: r.images.map((i) => i.url),
      adminReply: r.adminReply, adminRepliedAt: r.adminRepliedAt, edited: r.editCount > 0,
    }));
    return paginate(items, total, q.page, q.pageSize);
  }

  /** Lignes de commande admissibles (commande livrée) non encore évaluées. */
  async eligible(userId: string, productId: string) {
    return this.prisma.orderLine.findFirst({
      where: { productId, order: { userId, status: 'DELIVERED' }, reviews: { none: {} } },
      orderBy: { order: { createdAt: 'desc' } },
    });
  }

  async canReview(userId: string, productId: string) {
    const existing = await this.prisma.review.findUnique({ where: { userId_productId: { userId, productId } } });
    if (existing) return { canReview: false, reason: 'already_reviewed', reviewId: existing.id };
    const line = await this.eligible(userId, productId);
    if (line) return { canReview: true };
    const bought = await this.prisma.orderLine.count({ where: { productId, order: { userId, status: { in: SOLD_STATUSES } } } });
    return { canReview: false, reason: bought ? 'not_delivered' : 'not_purchased' };
  }

  /** Seuls les acheteurs d'une ligne livrée peuvent publier un avis (vérifié) — modéré avant publication. */
  async create(userId: string, productId: string, input: { rating: number; title?: string; comment: string; locale: string }) {
    if (await this.prisma.review.findUnique({ where: { userId_productId: { userId, productId } } })) throw new AppError('review.duplicate', 'Vous avez déjà évalué ce produit', 409);
    const line = await this.eligible(userId, productId);
    if (!line) throw new AppError('review.not_eligible', 'Seuls les clients ayant reçu ce produit peuvent laisser un avis', 403);
    const links = (input.comment.match(SPAM) ?? []).length;
    if (links > 0) throw new AppError('review.links_forbidden', 'Les liens ne sont pas autorisés dans les avis', 422);
    return this.prisma.review.create({ data: { userId, productId, orderLineId: line.id, rating: input.rating, title: input.title, comment: input.comment, locale: input.locale, isVerified: true, status: 'PENDING' } });
  }

  async update(userId: string, reviewId: string, input: { rating: number; title?: string; comment: string }) {
    const r = await this.prisma.review.findFirst({ where: { id: reviewId, userId } });
    if (!r) throw NotFound('review');
    if ((input.comment.match(SPAM) ?? []).length) throw new AppError('review.links_forbidden', 'Les liens ne sont pas autorisés dans les avis', 422);
    return this.prisma.$transaction(async (tx) => {
      await tx.reviewRevision.create({ data: { reviewId, rating: r.rating, title: r.title, comment: r.comment } });
      const updated = await tx.review.update({ where: { id: reviewId }, data: { ...input, status: 'PENDING', editCount: { increment: 1 } } });
      await this.recompute(tx, r.productId);
      return updated;
    });
  }

  async report(userId: string, reviewId: string, reason: string) {
    const r = await this.prisma.review.findUnique({ where: { id: reviewId } });
    if (!r || r.status !== 'APPROVED') throw NotFound('review');
    await this.prisma.reviewReport.upsert({ where: { reviewId_userId: { reviewId, userId } }, create: { reviewId, userId, reason }, update: { reason } });
  }

  mine(userId: string) {
    return this.prisma.review.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, include: { product: { select: { translations: { select: { locale: true, name: true, slug: true } } } } } });
  }
}
