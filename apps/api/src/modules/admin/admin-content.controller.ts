import { Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { PrismaService, Prisma } from '../../database';
import { CurrentUser, RequirePermissions, type AuthUser } from '../../common/request-context';
import { ApiZodBody, ZBody } from '../../common/zod';
import { NotFound } from '../../common/errors';
import { AuditService } from '../audit/audit.service';
import { PricingService } from '../pricing/pricing.service';
import { ReviewsService } from '../reviews/reviews.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PostgresSearchEngine } from '../search/postgres-search.engine';
import { announcementSchema, campaignSchema, pageSchema, promotionSchema, reviewModerationSchema, sectionSchema, synonymSchema } from './admin.schemas';

const json = (v: unknown) => v as Prisma.InputJsonValue;

@ApiTags('admin · contenu & marketing')
@Controller('admin')
export class AdminContentController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly pricing: PricingService,
    private readonly reviews: ReviewsService,
    private readonly notifications: NotificationsService,
    private readonly search: PostgresSearchEngine,
  ) {}

  // ── Promotions ──
  @RequirePermissions('promotions.write')
  @Get('promotions')
  promotions() {
    return this.prisma.promotion.findMany({ orderBy: { createdAt: 'desc' }, include: { products: { select: { productId: true } }, categories: { select: { categoryId: true } }, _count: { select: { redemptions: true } } } });
  }

  private async savePromotion(id: string | null, b: z.infer<typeof promotionSchema>, actorId: string) {
    const { productIds, categoryIds, translations, ...data } = b;
    const p = await this.prisma.$transaction(async (tx) => {
      const saved = id ? await tx.promotion.update({ where: { id }, data: { ...data, translations: json(translations) } }) : await tx.promotion.create({ data: { ...data, translations: json(translations) } });
      await tx.promotionProduct.deleteMany({ where: { promotionId: saved.id } });
      await tx.promotionCategory.deleteMany({ where: { promotionId: saved.id } });
      if (b.scope === 'PRODUCT' || b.scope === 'ORDER') await tx.promotionProduct.createMany({ data: productIds.map((productId) => ({ promotionId: saved.id, productId })) });
      if (b.scope === 'CATEGORY' || b.scope === 'ORDER') await tx.promotionCategory.createMany({ data: categoryIds.map((categoryId) => ({ promotionId: saved.id, categoryId })) });
      await this.audit.log({ actorId, action: id ? 'promotion.update' : 'promotion.create', entity: 'promotion', entityId: saved.id, metadata: { type: b.type, value: b.value, code: b.code } }, tx);
      return saved;
    });
    this.pricing.invalidate();
    return p;
  }

  @RequirePermissions('promotions.write')
  @Post('promotions')
  @ApiZodBody(promotionSchema)
  createPromotion(@ZBody(promotionSchema) b: z.infer<typeof promotionSchema>, @CurrentUser() u: AuthUser) {
    return this.savePromotion(null, b, u.id);
  }

  @RequirePermissions('promotions.write')
  @Put('promotions/:id')
  @ApiZodBody(promotionSchema)
  updatePromotion(@Param('id', ParseUUIDPipe) id: string, @ZBody(promotionSchema) b: z.infer<typeof promotionSchema>, @CurrentUser() u: AuthUser) {
    return this.savePromotion(id, b, u.id);
  }

  // ── Campagnes / sections / annonces / pages ──
  private generic<T extends 'campaign' | 'homeSection' | 'announcement' | 'contentPage'>(model: T) {
    return this.prisma[model] as unknown as {
      findMany: (a: object) => Promise<unknown[]>;
      create: (a: { data: object }) => Promise<{ id: string }>;
      update: (a: { where: { id: string }; data: object }) => Promise<{ id: string }>;
      delete: (a: { where: { id: string } }) => Promise<unknown>;
    };
  }

  private async save(model: 'campaign' | 'homeSection' | 'announcement' | 'contentPage', id: string | null, data: Record<string, unknown>, actorId: string) {
    const payload = { ...data, translations: json(data['translations']) };
    const r = id ? await this.generic(model).update({ where: { id }, data: payload }) : await this.generic(model).create({ data: payload });
    await this.audit.log({ actorId, action: `${model}.${id ? 'update' : 'create'}`, entity: model, entityId: r.id });
    return r;
  }

  @RequirePermissions('content.write')
  @Get('campaigns')
  campaigns() {
    return this.generic('campaign').findMany({ orderBy: { position: 'asc' } });
  }
  @RequirePermissions('content.write')
  @Post('campaigns')
  @ApiZodBody(campaignSchema)
  createCampaign(@ZBody(campaignSchema) b: z.infer<typeof campaignSchema>, @CurrentUser() u: AuthUser) {
    return this.save('campaign', null, b, u.id);
  }
  @RequirePermissions('content.write')
  @Put('campaigns/:id')
  @ApiZodBody(campaignSchema)
  updateCampaign(@Param('id', ParseUUIDPipe) id: string, @ZBody(campaignSchema) b: z.infer<typeof campaignSchema>, @CurrentUser() u: AuthUser) {
    return this.save('campaign', id, b, u.id);
  }

  @RequirePermissions('content.write')
  @Get('sections')
  sections() {
    return this.generic('homeSection').findMany({ orderBy: { position: 'asc' } });
  }
  @RequirePermissions('content.write')
  @Post('sections')
  @ApiZodBody(sectionSchema)
  createSection(@ZBody(sectionSchema) b: z.infer<typeof sectionSchema>, @CurrentUser() u: AuthUser) {
    return this.save('homeSection', null, b, u.id);
  }
  @RequirePermissions('content.write')
  @Put('sections/:id')
  @ApiZodBody(sectionSchema)
  updateSection(@Param('id', ParseUUIDPipe) id: string, @ZBody(sectionSchema) b: z.infer<typeof sectionSchema>, @CurrentUser() u: AuthUser) {
    return this.save('homeSection', id, b, u.id);
  }

  @RequirePermissions('content.write')
  @Get('announcements')
  announcements() {
    return this.generic('announcement').findMany({ orderBy: { position: 'asc' } });
  }
  @RequirePermissions('content.write')
  @Post('announcements')
  @ApiZodBody(announcementSchema)
  createAnnouncement(@ZBody(announcementSchema) b: z.infer<typeof announcementSchema>, @CurrentUser() u: AuthUser) {
    return this.save('announcement', null, b, u.id);
  }
  @RequirePermissions('content.write')
  @Put('announcements/:id')
  @ApiZodBody(announcementSchema)
  updateAnnouncement(@Param('id', ParseUUIDPipe) id: string, @ZBody(announcementSchema) b: z.infer<typeof announcementSchema>, @CurrentUser() u: AuthUser) {
    return this.save('announcement', id, b, u.id);
  }
  @RequirePermissions('content.write')
  @HttpCode(204)
  @Delete('announcements/:id')
  async deleteAnnouncement(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    await this.generic('announcement').delete({ where: { id } });
    await this.audit.log({ actorId: u.id, action: 'announcement.delete', entity: 'announcement', entityId: id });
  }

  @RequirePermissions('content.write')
  @Get('pages')
  pages() {
    return this.generic('contentPage').findMany({ orderBy: { key: 'asc' } });
  }
  @RequirePermissions('content.write')
  @Post('pages')
  @ApiZodBody(pageSchema)
  createPage(@ZBody(pageSchema) b: z.infer<typeof pageSchema>, @CurrentUser() u: AuthUser) {
    return this.save('contentPage', null, b, u.id);
  }
  @RequirePermissions('content.write')
  @Put('pages/:id')
  @ApiZodBody(pageSchema)
  updatePage(@Param('id', ParseUUIDPipe) id: string, @ZBody(pageSchema) b: z.infer<typeof pageSchema>, @CurrentUser() u: AuthUser) {
    return this.save('contentPage', id, b, u.id);
  }

  // ── Avis : modération ──
  @RequirePermissions('reviews.moderate')
  @Get('reviews')
  reviewList(@Query('status') status?: string) {
    return this.prisma.review.findMany({
      where: status ? { status: status as never } : {},
      orderBy: { createdAt: 'desc' }, take: 200,
      include: { user: { select: { email: true, firstName: true } }, product: { select: { reference: true } }, _count: { select: { reports: true } }, reports: { select: { reason: true, createdAt: true } }, revisions: true },
    });
  }

  @RequirePermissions('reviews.moderate')
  @Patch('reviews/:id')
  @ApiZodBody(reviewModerationSchema)
  async moderate(@Param('id', ParseUUIDPipe) id: string, @ZBody(reviewModerationSchema) b: z.infer<typeof reviewModerationSchema>, @CurrentUser() u: AuthUser) {
    const r = await this.prisma.review.findUnique({ where: { id } });
    if (!r) throw NotFound('review');
    await this.prisma.$transaction(async (tx) => {
      await tx.review.update({ where: { id }, data: { ...(b.status ? { status: b.status } : {}), ...(b.adminReply !== undefined ? { adminReply: b.adminReply, adminRepliedAt: b.adminReply ? new Date() : null } : {}) } });
      await this.reviews.recompute(tx, r.productId);
      await this.audit.log({ actorId: u.id, action: 'review.moderate', entity: 'review', entityId: id, metadata: b }, tx);
      if (b.status) await this.notifications.notify(r.userId, 'review', `review.status.${b.status}`, {}, undefined, tx);
    });
    return { ok: true };
  }

  // ── Recherche & traductions ──
  @RequirePermissions('translations.write')
  @Get('synonyms')
  synonyms() {
    return this.prisma.searchSynonym.findMany({ orderBy: { createdAt: 'desc' } });
  }
  @RequirePermissions('translations.write')
  @Post('synonyms')
  @ApiZodBody(synonymSchema)
  async createSynonym(@ZBody(synonymSchema) b: z.infer<typeof synonymSchema>, @CurrentUser() u: AuthUser) {
    const s = await this.prisma.searchSynonym.create({ data: { terms: b.terms.map((t) => t.toLowerCase()) } });
    this.search.invalidateSynonyms();
    await this.audit.log({ actorId: u.id, action: 'synonym.create', entity: 'synonym', entityId: s.id, metadata: b });
    return s;
  }
  @RequirePermissions('translations.write')
  @HttpCode(204)
  @Delete('synonyms/:id')
  async deleteSynonym(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    await this.prisma.searchSynonym.delete({ where: { id } });
    this.search.invalidateSynonyms();
    await this.audit.log({ actorId: u.id, action: 'synonym.delete', entity: 'synonym', entityId: id });
  }

  /** Rapport des traductions manquantes (catalogue) — exigence 25. */
  @RequirePermissions('translations.write')
  @Get('translations/missing')
  async missing() {
    const locales = ['fr', 'es'];
    const [products, categories, attributes] = await Promise.all([
      this.prisma.product.findMany({ where: { status: { not: 'ARCHIVED' } }, select: { id: true, reference: true, translations: { select: { locale: true } } } }),
      this.prisma.category.findMany({ select: { id: true, code: true, translations: { select: { locale: true } } } }),
      this.prisma.attribute.findMany({ select: { id: true, code: true, translations: { select: { locale: true } } } }),
    ]);
    const report = <T extends { translations: { locale: string }[] }>(rows: T[], key: (r: T) => string) =>
      rows.flatMap((r) => locales.filter((l) => !r.translations.some((t) => t.locale === l)).map((l) => ({ id: key(r), locale: l })));
    return { products: report(products, (r) => r.reference), categories: report(categories, (r) => r.code), attributes: report(attributes, (r) => r.code) };
  }
}
