import { Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { slugify } from '@novavox/shared';
import { PrismaService } from '../../database';
import { CurrentUser, RequirePermissions, type AuthUser } from '../../common/request-context';
import { ApiZodBody, ZBody, ZQuery } from '../../common/zod';
import { AppError, NotFound } from '../../common/errors';
import { AuditService } from '../audit/audit.service';
import { CategoryTreeService } from '../categories/category-tree.service';
import { rebuildSearchText } from '../search/search-text';
import { AdminProductsService } from './admin-products.service';
import { adminListQuery, attributeSchema, brandSchema, categorySchema, collectionSchema, productUpsertSchema, type AdminListQuery } from './admin.schemas';

@ApiTags('admin · catalogue')
@Controller('admin')
export class AdminCatalogController {
  constructor(private readonly products: AdminProductsService, private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly tree: CategoryTreeService) {}

  // ── Produits ──
  @RequirePermissions('catalog.read')
  @Get('products')
  list(@ZQuery(adminListQuery) q: AdminListQuery, @Query('categoryId') categoryId?: string) {
    return this.products.list({ ...q, categoryId });
  }

  @RequirePermissions('catalog.read')
  @Get('products/export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="novavox-produits.csv"')
  export() {
    return this.products.exportCsv();
  }

  @RequirePermissions('catalog.read')
  @Get('products/:id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.get(id);
  }

  @RequirePermissions('catalog.read')
  @Get('products/:id/publication-check')
  async check(@Param('id', ParseUUIDPipe) id: string) {
    return { issues: await this.products.publicationIssues(id) };
  }

  @RequirePermissions('catalog.write')
  @Post('products')
  @ApiZodBody(productUpsertSchema)
  create(@ZBody(productUpsertSchema) b: z.infer<typeof productUpsertSchema>, @CurrentUser() u: AuthUser) {
    return this.products.upsert(null, b, u.id);
  }

  @RequirePermissions('catalog.write')
  @Put('products/:id')
  @ApiZodBody(productUpsertSchema)
  update(@Param('id', ParseUUIDPipe) id: string, @ZBody(productUpsertSchema) b: z.infer<typeof productUpsertSchema>, @CurrentUser() u: AuthUser) {
    return this.products.upsert(id, b, u.id);
  }

  @RequirePermissions('catalog.write')
  @Post('products/:id/duplicate')
  duplicate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.products.duplicate(id, u.id);
  }

  @RequirePermissions('catalog.publish')
  @Post('products/:id/publish')
  publish(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.products.setStatus(id, 'PUBLISHED', u.id);
  }

  @RequirePermissions('catalog.publish')
  @Post('products/:id/unpublish')
  unpublish(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.products.setStatus(id, 'DRAFT', u.id);
  }

  @RequirePermissions('catalog.publish')
  @Post('products/:id/archive')
  archive(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.products.setStatus(id, 'ARCHIVED', u.id);
  }

  @RequirePermissions('catalog.publish')
  @HttpCode(204)
  @Delete('products/:id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.products.remove(id, u.id);
  }

  // ── Catégories ──
  @RequirePermissions('catalog.read')
  @Get('categories')
  categories() {
    return this.prisma.category.findMany({ orderBy: [{ parentId: 'asc' }, { position: 'asc' }], include: { translations: true, attributes: true, _count: { select: { products: true, children: true } } } });
  }

  private async saveCategory(id: string | null, b: z.infer<typeof categorySchema>, actorId: string) {
    if (id && b.parentId) {
      // Interdit de déplacer une catégorie sous l'un de ses descendants (cycle).
      const descendants = await this.tree.descendantIds(id);
      if (b.parentId === id || descendants.includes(b.parentId)) throw new AppError('category.cycle', 'Déplacement impossible : cycle dans l’arborescence', 422);
    }
    const saved = await this.prisma.$transaction(async (tx) => {
      const data = { code: b.code, parentId: b.parentId ?? null, imageUrl: b.imageUrl ?? null, icon: b.icon ?? null, position: b.position, status: b.status, showOnHome: b.showOnHome };
      const c = id ? await tx.category.update({ where: { id }, data }) : await tx.category.create({ data });
      for (const t of b.translations) {
        const slug = t.slug ?? slugify(t.name);
        const tdata = { name: t.name, slug, description: t.description, seoTitle: t.seoTitle, seoDescription: t.seoDescription };
        await tx.categoryTranslation.upsert({ where: { categoryId_locale: { categoryId: c.id, locale: t.locale } }, create: { categoryId: c.id, locale: t.locale, ...tdata }, update: tdata });
      }
      await tx.categoryAttribute.deleteMany({ where: { categoryId: c.id } });
      for (const a of b.attributes) await tx.categoryAttribute.create({ data: { categoryId: c.id, ...a } });
      await this.audit.log({ actorId, action: id ? 'category.update' : 'category.create', entity: 'category', entityId: c.id, metadata: { code: b.code, parentId: b.parentId } }, tx);
      return c;
    });
    this.tree.invalidate();
    return saved;
  }

  @RequirePermissions('categories.write')
  @Post('categories')
  @ApiZodBody(categorySchema)
  createCategory(@ZBody(categorySchema) b: z.infer<typeof categorySchema>, @CurrentUser() u: AuthUser) {
    return this.saveCategory(null, b, u.id);
  }

  @RequirePermissions('categories.write')
  @Put('categories/:id')
  @ApiZodBody(categorySchema)
  updateCategory(@Param('id', ParseUUIDPipe) id: string, @ZBody(categorySchema) b: z.infer<typeof categorySchema>, @CurrentUser() u: AuthUser) {
    return this.saveCategory(id, b, u.id);
  }

  /** Suppression uniquement sans dépendances (produits, sous-catégories) ; sinon archivage. */
  @RequirePermissions('categories.write')
  @HttpCode(204)
  @Delete('categories/:id')
  async deleteCategory(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    const c = await this.prisma.category.findUnique({ where: { id }, include: { _count: { select: { products: true, children: true } } } });
    if (!c) throw NotFound('category');
    if (c._count.products || c._count.children) throw new AppError('category.has_dependencies', 'Catégorie utilisée : déplacez ses produits et sous-catégories ou archivez-la', 409, c._count);
    await this.prisma.category.delete({ where: { id } });
    await this.audit.log({ actorId: u.id, action: 'category.delete', entity: 'category', entityId: id });
    this.tree.invalidate();
  }

  // ── Attributs ──
  @RequirePermissions('catalog.read')
  @Get('attributes')
  attributes() {
    return this.prisma.attribute.findMany({ orderBy: { position: 'asc' }, include: { translations: true, options: { orderBy: { position: 'asc' }, include: { translations: true } }, categories: { select: { categoryId: true } } } });
  }

  private async saveAttribute(id: string | null, b: z.infer<typeof attributeSchema>, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const data = { code: b.code, dataType: b.dataType, unit: b.unit ?? null, isFilterable: b.isFilterable, isComparable: b.isComparable, isVariantAxis: b.isVariantAxis, position: b.position };
      const a = id ? await tx.attribute.update({ where: { id }, data }) : await tx.attribute.create({ data });
      for (const t of b.translations) await tx.attributeTranslation.upsert({ where: { attributeId_locale: { attributeId: a.id, locale: t.locale } }, create: { attributeId: a.id, ...t }, update: { name: t.name } });
      const keep = b.options.map((o) => o.code);
      const removable = await tx.attributeOption.findMany({ where: { attributeId: a.id, code: { notIn: keep } }, include: { _count: { select: { values: true } } } });
      for (const r of removable) {
        if (r._count.values) throw new AppError('attribute.option_in_use', `La valeur « ${r.code} » est utilisée par des produits`, 409);
        await tx.attributeOption.delete({ where: { id: r.id } });
      }
      for (const o of b.options) {
        const opt = await tx.attributeOption.upsert({ where: { attributeId_code: { attributeId: a.id, code: o.code } }, create: { attributeId: a.id, code: o.code, swatch: o.swatch ?? null, position: o.position }, update: { swatch: o.swatch ?? null, position: o.position } });
        for (const [locale, label] of Object.entries(o.labels)) if (label) await tx.attributeOptionTranslation.upsert({ where: { optionId_locale: { optionId: opt.id, locale } }, create: { optionId: opt.id, locale, label }, update: { label } });
      }
      await this.audit.log({ actorId, action: id ? 'attribute.update' : 'attribute.create', entity: 'attribute', entityId: a.id, metadata: { code: b.code } }, tx);
      return a;
    });
  }

  @RequirePermissions('catalog.write')
  @Post('attributes')
  @ApiZodBody(attributeSchema)
  createAttribute(@ZBody(attributeSchema) b: z.infer<typeof attributeSchema>, @CurrentUser() u: AuthUser) {
    return this.saveAttribute(null, b, u.id);
  }

  @RequirePermissions('catalog.write')
  @Put('attributes/:id')
  @ApiZodBody(attributeSchema)
  updateAttribute(@Param('id', ParseUUIDPipe) id: string, @ZBody(attributeSchema) b: z.infer<typeof attributeSchema>, @CurrentUser() u: AuthUser) {
    return this.saveAttribute(id, b, u.id);
  }

  // ── Marques ──
  @RequirePermissions('catalog.read')
  @Get('brands')
  brands() {
    return this.prisma.brand.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { products: true } } } });
  }

  @RequirePermissions('catalog.write')
  @Post('brands')
  @ApiZodBody(brandSchema)
  async createBrand(@ZBody(brandSchema) b: z.infer<typeof brandSchema>, @CurrentUser() u: AuthUser) {
    const brand = await this.prisma.brand.create({ data: b });
    await this.audit.log({ actorId: u.id, action: 'brand.create', entity: 'brand', entityId: brand.id });
    return brand;
  }

  @RequirePermissions('catalog.write')
  @Put('brands/:id')
  @ApiZodBody(brandSchema)
  async updateBrand(@Param('id', ParseUUIDPipe) id: string, @ZBody(brandSchema) b: z.infer<typeof brandSchema>, @CurrentUser() u: AuthUser) {
    const brand = await this.prisma.brand.update({ where: { id }, data: b });
    const products = await this.prisma.product.findMany({ where: { brandId: id }, select: { id: true } });
    for (const p of products) await rebuildSearchText(this.prisma, p.id);
    await this.audit.log({ actorId: u.id, action: 'brand.update', entity: 'brand', entityId: id });
    return brand;
  }

  // ── Collections ──
  @RequirePermissions('catalog.read')
  @Get('collections')
  collections() {
    return this.prisma.collection.findMany({ orderBy: { position: 'asc' }, include: { products: { orderBy: { position: 'asc' }, select: { productId: true } } } });
  }

  private async saveCollection(id: string | null, b: z.infer<typeof collectionSchema>, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const { productIds, ...data } = b;
      const c = id ? await tx.collection.update({ where: { id }, data }) : await tx.collection.create({ data });
      await tx.collectionProduct.deleteMany({ where: { collectionId: c.id } });
      await tx.collectionProduct.createMany({ data: productIds.map((productId, position) => ({ collectionId: c.id, productId, position })) });
      await this.audit.log({ actorId, action: id ? 'collection.update' : 'collection.create', entity: 'collection', entityId: c.id }, tx);
      return c;
    });
  }

  @RequirePermissions('content.write')
  @Post('collections')
  @ApiZodBody(collectionSchema)
  createCollection(@ZBody(collectionSchema) b: z.infer<typeof collectionSchema>, @CurrentUser() u: AuthUser) {
    return this.saveCollection(null, b, u.id);
  }

  @RequirePermissions('content.write')
  @Put('collections/:id')
  @ApiZodBody(collectionSchema)
  updateCollection(@Param('id', ParseUUIDPipe) id: string, @ZBody(collectionSchema) b: z.infer<typeof collectionSchema>, @CurrentUser() u: AuthUser) {
    return this.saveCollection(id, b, u.id);
  }
}
