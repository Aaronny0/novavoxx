import { Injectable } from '@nestjs/common';
import { slugify } from '@novavox/shared';
import { PrismaService, Prisma, type Tx } from '../../database';
import { AppError, NotFound } from '../../common/errors';
import { paginate } from '../../common/pagination';
import { AuditService } from '../audit/audit.service';
import { CategoryTreeService } from '../categories/category-tree.service';
import { rebuildSearchText } from '../search/search-text';
import type { AdminListQuery, ProductUpsert } from './admin.schemas';

@Injectable()
export class AdminProductsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly tree: CategoryTreeService) {}

  async list(q: AdminListQuery & { categoryId?: string }) {
    const where: Prisma.ProductWhereInput = {
      ...(q.status ? { status: q.status as never } : {}),
      ...(q.categoryId ? { categoryId: q.categoryId } : {}),
      ...(q.q ? { OR: [{ reference: { contains: q.q, mode: 'insensitive' } }, { translations: { some: { name: { contains: q.q, mode: 'insensitive' } } } }, { variants: { some: { sku: { contains: q.q, mode: 'insensitive' } } } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.product.findMany({
        where, orderBy: { updatedAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize,
        include: { translations: { select: { locale: true, name: true, slug: true } }, brand: { select: { name: true } }, images: { take: 1, orderBy: { position: 'asc' } }, variants: { select: { id: true, sku: true, priceAmount: true, status: true, inventory: true } }, category: { select: { code: true } } },
      }),
      this.prisma.product.count({ where }),
    ]);
    return paginate(rows, total, q.page, q.pageSize);
  }

  async get(id: string) {
    const p = await this.prisma.product.findUnique({
      where: { id },
      include: {
        translations: true, brand: true, images: { orderBy: { position: 'asc' }, include: { variant: { select: { sku: true } } } }, values: { include: { option: true } },
        variants: { orderBy: { position: 'asc' }, include: { inventory: true, values: true } },
        sources: { include: { supplier: { select: { name: true } } } },
      },
    });
    if (!p) throw NotFound('product');
    return p;
  }

  /** Attributs applicables : ceux de la catégorie et de ses ancêtres. */
  private async applicableAttributes(db: Tx | PrismaService, categoryId: string) {
    const path = await this.tree.ancestorIds(categoryId);
    return db.categoryAttribute.findMany({ where: { categoryId: { in: path } }, include: { attribute: { include: { options: true } } } });
  }

  private async writeAttributes(tx: Tx, productId: string, input: ProductUpsert) {
    const applicable = await this.applicableAttributes(tx, input.categoryId);
    const byId = new Map(applicable.map((a) => [a.attributeId, a.attribute]));
    await tx.attributeValue.deleteMany({ where: { productId } });
    for (const a of input.attributes) {
      const attr = byId.get(a.attributeId);
      if (!attr) throw new AppError('product.attribute_not_in_category', `L'attribut ${a.attributeId} ne s'applique pas à cette catégorie`, 422);
      const base = { attributeId: attr.id, productId };
      switch (attr.dataType) {
        case 'OPTION':
        case 'MULTI_OPTION': {
          const ids = (a.optionIds ?? []).filter((id) => attr.options.some((o) => o.id === id));
          if (attr.dataType === 'OPTION' && ids.length > 1) throw new AppError('product.attribute_single', `${attr.code} : une seule valeur`, 422);
          for (const optionId of ids) await tx.attributeValue.create({ data: { ...base, optionId } });
          break;
        }
        case 'NUMBER':
        case 'MEASURE':
          if (a.valueNumber !== undefined) await tx.attributeValue.create({ data: { ...base, valueNumber: new Prisma.Decimal(a.valueNumber) } });
          break;
        case 'BOOLEAN':
          if (a.valueBoolean !== undefined) await tx.attributeValue.create({ data: { ...base, valueBoolean: a.valueBoolean } });
          break;
        case 'DATE':
          if (a.valueDate) await tx.attributeValue.create({ data: { ...base, valueDate: a.valueDate } });
          break;
        default:
          if (a.valueText || a.valueI18n) await tx.attributeValue.create({ data: { ...base, valueText: a.valueText ?? a.valueI18n?.fr ?? null, valueI18n: a.valueI18n ?? undefined } });
      }
    }
  }

  private async writeVariants(tx: Tx, productId: string, input: ProductUpsert) {
    const skus = input.variants.map((v) => v.sku);
    if (new Set(skus).size !== skus.length) throw new AppError('product.duplicate_sku', 'SKU en double dans le formulaire', 422);
    const clash = await tx.productVariant.findFirst({ where: { sku: { in: skus }, productId: { not: productId } }, select: { sku: true } });
    if (clash) throw new AppError('product.sku_taken', `Le SKU ${clash.sku} est déjà utilisé`, 409);

    const existing = await tx.productVariant.findMany({ where: { productId }, include: { _count: { select: { orderLines: true } } } });
    const keepIds = new Set(input.variants.map((v) => v.id).filter(Boolean));
    for (const ex of existing) {
      if (keepIds.has(ex.id)) continue;
      // Une variante déjà commandée n'est jamais supprimée : elle est archivée (historique intact).
      if (ex._count.orderLines > 0) await tx.productVariant.update({ where: { id: ex.id }, data: { status: 'ARCHIVED', isDefault: false } });
      else await tx.productVariant.delete({ where: { id: ex.id } });
    }
    const hasDefault = input.variants.some((v) => v.isDefault);
    // Index unique partiel « une variante par défaut » : on retire l'ancien défaut avant d'écrire le nouveau.
    await tx.productVariant.updateMany({ where: { productId }, data: { isDefault: false } });
    const ids: Record<string, string> = {};
    for (const [position, v] of input.variants.entries()) {
      const data = { sku: v.sku, priceAmount: v.priceAmount, weightGrams: v.weightGrams, status: v.status, fulfillmentMode: v.fulfillmentMode ?? null, position, isDefault: hasDefault ? v.isDefault : position === 0 };
      const saved = v.id && existing.some((e) => e.id === v.id)
        ? await tx.productVariant.update({ where: { id: v.id }, data })
        : await tx.productVariant.create({ data: { ...data, productId } });
      ids[v.sku] = saved.id;
      await tx.inventory.upsert({ where: { variantId: saved.id }, create: { variantId: saved.id, quantity: 0, alertThreshold: v.alertThreshold ?? 5 }, update: v.alertThreshold !== undefined ? { alertThreshold: v.alertThreshold } : {} });
      await tx.attributeValue.deleteMany({ where: { variantId: saved.id } });
      for (const axis of v.axes) await tx.attributeValue.create({ data: { variantId: saved.id, attributeId: axis.attributeId, optionId: axis.optionId } });
    }
    return ids;
  }

  private async writeImages(tx: Tx, productId: string, input: ProductUpsert, skuToId: Record<string, string>) {
    await tx.productImage.deleteMany({ where: { productId } });
    for (const [position, img] of input.images.entries()) {
      await tx.productImage.create({ data: { productId, url: img.url, alt: img.alt ?? undefined, kind: img.kind, position, variantId: img.variantSku ? (skuToId[img.variantSku] ?? null) : null } });
    }
  }

  async upsert(id: string | null, input: ProductUpsert, actorId: string) {
    const category = await this.prisma.category.findUnique({ where: { id: input.categoryId } });
    if (!category) throw new AppError('category.not_found', 'Catégorie introuvable', 422);
    const product = await this.prisma.$transaction(async (tx) => {
      const data = { reference: input.reference, categoryId: input.categoryId, brandId: input.brandId ?? null, fulfillmentMode: input.fulfillmentMode, taxCategory: input.taxCategory };
      const p = id ? await tx.product.update({ where: { id }, data }) : await tx.product.create({ data: { ...data, status: 'DRAFT' } });
      for (const t of input.translations) {
        const slug = t.slug ?? slugify(t.name);
        const taken = await tx.productTranslation.findFirst({ where: { locale: t.locale, slug, productId: { not: p.id } } });
        if (taken) throw new AppError('product.slug_taken', `Le slug « ${slug} » (${t.locale}) est déjà utilisé`, 409);
        const tdata = { name: t.name, slug, shortDescription: t.shortDescription, description: t.description, seoTitle: t.seoTitle, seoDescription: t.seoDescription };
        await tx.productTranslation.upsert({ where: { productId_locale: { productId: p.id, locale: t.locale } }, create: { productId: p.id, locale: t.locale, ...tdata }, update: tdata });
      }
      await this.writeAttributes(tx, p.id, input);
      const skuToId = await this.writeVariants(tx, p.id, input);
      await this.writeImages(tx, p.id, input, skuToId);
      await rebuildSearchText(tx, p.id);
      await this.audit.log({ actorId, action: id ? 'product.update' : 'product.create', entity: 'product', entityId: p.id, metadata: { reference: input.reference } }, tx);
      return p;
    }, { timeout: 30_000 });
    return this.get(product.id);
  }

  /** Contrôles avant publication : toute anomalie bloque la mise en ligne. */
  async publicationIssues(id: string): Promise<string[]> {
    const p = await this.get(id);
    const issues: string[] = [];
    for (const l of ['fr', 'es']) if (!p.translations.some((t) => t.locale === l)) issues.push(`translation.missing.${l}`);
    const active = p.variants.filter((v) => v.status === 'PUBLISHED');
    if (active.length === 0) issues.push('variants.none_published');
    if (active.some((v) => v.priceAmount <= 0)) issues.push('variants.price_zero');
    if (p.images.length === 0) issues.push('images.none');
    const required = (await this.applicableAttributes(this.prisma, p.categoryId)).filter((a) => a.isRequired && !a.attribute.isVariantAxis);
    for (const r of required) if (!p.values.some((v) => v.attributeId === r.attributeId)) issues.push(`attribute.required.${r.attribute.code}`);
    const cat = await this.prisma.category.findUnique({ where: { id: p.categoryId } });
    if (cat?.status !== 'ACTIVE') issues.push('category.inactive');
    return issues;
  }

  async setStatus(id: string, status: 'PUBLISHED' | 'DRAFT' | 'ARCHIVED', actorId: string) {
    if (status === 'PUBLISHED') {
      const issues = await this.publicationIssues(id);
      if (issues.length) throw new AppError('product.not_publishable', 'Le produit ne peut pas être publié', 422, issues);
    }
    const p = await this.prisma.product.update({ where: { id }, data: { status, ...(status === 'PUBLISHED' ? { publishedAt: new Date() } : {}) } });
    await this.audit.log({ actorId, action: `product.${status.toLowerCase()}`, entity: 'product', entityId: id });
    return p;
  }

  async duplicate(id: string, actorId: string) {
    const p = await this.get(id);
    const suffix = Date.now().toString(36).slice(-5);
    const input: ProductUpsert = {
      reference: `${p.reference}-COPY-${suffix}`.slice(0, 60),
      categoryId: p.categoryId, brandId: p.brandId, fulfillmentMode: p.fulfillmentMode, taxCategory: p.taxCategory,
      translations: p.translations.map((t) => ({ locale: t.locale as 'fr' | 'es', name: `${t.name} (copie)`, slug: `${t.slug}-copie-${suffix}`, shortDescription: t.shortDescription ?? undefined, description: t.description ?? undefined, seoTitle: t.seoTitle ?? undefined, seoDescription: t.seoDescription ?? undefined })),
      attributes: Object.values(p.values.reduce<Record<string, ProductUpsert['attributes'][number]>>((acc, v) => {
        const cur = acc[v.attributeId] ?? { attributeId: v.attributeId };
        if (v.optionId) cur.optionIds = [...(cur.optionIds ?? []), v.optionId];
        if (v.valueNumber != null) cur.valueNumber = Number(v.valueNumber);
        if (v.valueBoolean != null) cur.valueBoolean = v.valueBoolean;
        if (v.valueText) cur.valueText = v.valueText;
        if (v.valueI18n) cur.valueI18n = v.valueI18n as never;
        if (v.valueDate) cur.valueDate = v.valueDate;
        acc[v.attributeId] = cur;
        return acc;
      }, {})),
      variants: p.variants.filter((v) => v.status !== 'ARCHIVED').map((v) => ({ sku: `${v.sku}-C${suffix}`.slice(0, 80), priceAmount: v.priceAmount, weightGrams: v.weightGrams ?? undefined, isDefault: v.isDefault, status: v.status, fulfillmentMode: v.fulfillmentMode, alertThreshold: v.inventory?.alertThreshold, axes: v.values.filter((x) => x.optionId).map((x) => ({ attributeId: x.attributeId, optionId: x.optionId! })) })),
      images: p.images.map((i) => ({ url: i.url, alt: (i.alt as never) ?? undefined, kind: i.kind as 'image' | 'video', variantSku: i.variant?.sku ? `${i.variant.sku}-C${suffix}`.slice(0, 80) : undefined })),
    };
    return this.upsert(null, input, actorId);
  }

  /** Suppression définitive seulement sans historique commercial ; sinon archivage obligatoire. */
  async remove(id: string, actorId: string) {
    const used = await this.prisma.orderLine.count({ where: { productId: id } });
    if (used > 0) throw new AppError('product.has_orders', 'Produit présent dans des commandes : archivez-le au lieu de le supprimer', 409);
    await this.prisma.product.delete({ where: { id } });
    await this.audit.log({ actorId, action: 'product.delete', entity: 'product', entityId: id });
  }

  async exportCsv() {
    const rows = await this.prisma.product.findMany({ include: { translations: true, brand: true, category: true, variants: { include: { inventory: true } }, images: { orderBy: { position: 'asc' } } }, orderBy: { reference: 'asc' } });
    const esc = (v: unknown) => {
      const s = v == null ? '' : String(v);
      return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = ['reference', 'sku', 'status', 'category_code', 'brand', 'name_fr', 'name_es', 'short_description_fr', 'short_description_es', 'price', 'stock', 'reserved', 'image_urls'];
    const lines = [header.join(',')];
    for (const p of rows) {
      for (const v of p.variants) {
        const fr = p.translations.find((t) => t.locale === 'fr');
        const es = p.translations.find((t) => t.locale === 'es');
        lines.push([p.reference, v.sku, p.status, p.category.code, p.brand?.name, fr?.name, es?.name, fr?.shortDescription, es?.shortDescription, (v.priceAmount / 100).toFixed(2), v.inventory?.quantity ?? 0, v.inventory?.reserved ?? 0, p.images.map((i) => i.url).join('|')].map(esc).join(','));
      }
    }
    return lines.join('\n');
  }
}
