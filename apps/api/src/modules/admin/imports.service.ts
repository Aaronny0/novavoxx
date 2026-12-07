import { Injectable } from '@nestjs/common';
import { parse } from 'csv-parse/sync';
import { slugify } from '@novavox/shared';
import { PrismaService, Prisma } from '../../database';
import { AppError, NotFound } from '../../common/errors';
import { AuditService } from '../audit/audit.service';
import { InventoryService } from '../inventory/inventory.service';
import { rebuildSearchText } from '../search/search-text';

/**
 * Import de catalogue contrôlé (exigence 18.3) :
 *  1. dépôt du fichier → analyse et validation ligne par ligne (aucune écriture catalogue) ;
 *  2. prévisualisation des lignes valides / invalides / doublons ;
 *  3. validation explicite → création des produits en BROUILLON (jamais publiés automatiquement).
 *
 * Colonnes attendues (CSV, en-tête obligatoire) :
 *   reference, sku, category_code, name_fr, price
 * Facultatives :
 *   name_es, brand, short_description_fr, short_description_es, description_fr, description_es,
 *   stock, image_urls (séparées par |, https:// ou chemin local /…), supplier_reference, cost, mode
 * Le prix est en unités majeures (ex. 129.90) dans la devise de référence du catalogue.
 */
const REQUIRED = ['reference', 'sku', 'category_code', 'name_fr', 'price'] as const;
const MODES = ['STOCKED', 'MADE_TO_ORDER', 'DROPSHIP', 'HYBRID'];
const MAX_ROWS = 5000;

interface Mapped {
  reference: string;
  sku: string;
  categoryId: string;
  brandName?: string;
  name: { fr: string; es?: string };
  short: { fr?: string; es?: string };
  description: { fr?: string; es?: string };
  priceAmount: number;
  stock?: number;
  imageUrls: string[];
  supplierReference?: string;
  costAmount?: number;
  mode: string;
}

@Injectable()
export class ImportsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly inventory: InventoryService) {}

  list() {
    return this.prisma.importJob.findMany({ orderBy: { createdAt: 'desc' }, take: 100, include: { supplier: { select: { name: true } } } });
  }

  async get(id: string, status?: string) {
    const job = await this.prisma.importJob.findUnique({ where: { id }, include: { supplier: { select: { name: true } } } });
    if (!job) throw NotFound('import');
    const rows = await this.prisma.importRow.findMany({ where: { jobId: id, ...(status ? { status: status as never } : {}) }, orderBy: { rowNumber: 'asc' }, take: 500 });
    return { ...job, rows };
  }

  async upload(input: { fileName: string; content: string; supplierId?: string; delimiter: string }, actorId: string) {
    let records: Record<string, string>[];
    try {
      records = parse(input.content, { columns: (h: string[]) => h.map((c) => c.trim().toLowerCase()), skip_empty_lines: true, trim: true, delimiter: input.delimiter, bom: true, relax_column_count: true });
    } catch (e) {
      throw new AppError('import.parse_error', `Fichier illisible : ${(e as Error).message}`, 422);
    }
    if (records.length === 0) throw new AppError('import.empty', 'Aucune ligne à importer', 422);
    if (records.length > MAX_ROWS) throw new AppError('import.too_large', `Maximum ${MAX_ROWS} lignes par import`, 422);
    const missing = REQUIRED.filter((c) => !(c in records[0]!));
    if (missing.length) throw new AppError('import.missing_columns', `Colonnes obligatoires absentes : ${missing.join(', ')}`, 422, missing);

    const categories = new Map((await this.prisma.category.findMany({ select: { id: true, code: true } })).map((c) => [c.code, c.id]));
    const existingSkus = new Set((await this.prisma.productVariant.findMany({ where: { sku: { in: records.map((r) => r['sku'] ?? '') } }, select: { sku: true } })).map((v) => v.sku));
    const existingRefs = new Set((await this.prisma.product.findMany({ where: { reference: { in: records.map((r) => r['reference'] ?? '') } }, select: { reference: true } })).map((p) => p.reference));
    const seenSkus = new Set<string>();

    const rows = records.map((r, idx) => {
      const errors: string[] = [];
      const price = Number(String(r['price'] ?? '').replace(',', '.'));
      if (!r['reference']) errors.push('reference.required');
      if (!r['sku']) errors.push('sku.required');
      if (!r['name_fr']) errors.push('name_fr.required');
      const categoryId = categories.get(r['category_code'] ?? '');
      if (!categoryId) errors.push('category_code.unknown');
      if (!Number.isFinite(price) || price <= 0) errors.push('price.invalid');
      const stock = r['stock'] ? Number(r['stock']) : undefined;
      if (stock !== undefined && (!Number.isInteger(stock) || stock < 0)) errors.push('stock.invalid');
      const cost = r['cost'] ? Number(String(r['cost']).replace(',', '.')) : undefined;
      if (cost !== undefined && (!Number.isFinite(cost) || cost < 0)) errors.push('cost.invalid');
      const imageUrls = (r['image_urls'] ?? '').split('|').map((s) => s.trim()).filter(Boolean);
      // URL https distante, ou chemin servi par la boutique elle-même (ex. /catalog/amazon/x.jpg).
      if (imageUrls.some((u) => !/^(https:\/\/\S+|\/(?!\/)[\w\-./]+)$/.test(u) || u.includes('..'))) errors.push('image_urls.invalid');
      const mode = (r['mode'] ?? 'STOCKED').toUpperCase();
      if (!MODES.includes(mode)) errors.push('mode.invalid');

      let status: 'VALID' | 'INVALID' | 'DUPLICATE' = errors.length ? 'INVALID' : 'VALID';
      if (status === 'VALID' && (existingSkus.has(r['sku']!) || seenSkus.has(r['sku']!) || existingRefs.has(r['reference']!))) {
        status = 'DUPLICATE';
        errors.push(existingRefs.has(r['reference']!) ? 'reference.exists' : 'sku.exists');
      }
      seenSkus.add(r['sku'] ?? '');
      const mapped: Mapped | null = status === 'VALID' ? {
        reference: r['reference']!, sku: r['sku']!, categoryId: categoryId!, brandName: r['brand'] || undefined,
        name: { fr: r['name_fr']!, es: r['name_es'] || undefined },
        short: { fr: r['short_description_fr'] || undefined, es: r['short_description_es'] || undefined },
        description: { fr: r['description_fr'] || undefined, es: r['description_es'] || undefined },
        priceAmount: Math.round(price * 100), stock, imageUrls,
        supplierReference: r['supplier_reference'] || undefined, costAmount: cost !== undefined ? Math.round(cost * 100) : undefined, mode,
      } : null;
      return { rowNumber: idx + 2, raw: r, mapped, status, errors };
    });

    const valid = rows.filter((r) => r.status === 'VALID').length;
    const job = await this.prisma.importJob.create({
      data: {
        fileName: input.fileName, format: 'csv', supplierId: input.supplierId, createdById: actorId,
        status: valid === rows.length ? 'VALIDATED' : valid > 0 ? 'PARTIALLY_VALID' : 'FAILED',
        totalRows: rows.length, validRows: valid, invalidRows: rows.length - valid,
        rows: { create: rows.map((r) => ({ rowNumber: r.rowNumber, raw: r.raw as Prisma.InputJsonValue, mapped: (r.mapped ?? undefined) as Prisma.InputJsonValue | undefined, status: r.status, errors: r.errors.length ? r.errors : undefined })) },
      },
    });
    await this.audit.log({ actorId, action: 'import.upload', entity: 'import', entityId: job.id, metadata: { fileName: input.fileName, total: rows.length, valid } });
    return this.get(job.id);
  }

  /** Crée les produits des lignes valides en brouillon. */
  async commit(id: string, actorId: string) {
    const job = await this.prisma.importJob.findUnique({ where: { id } });
    if (!job) throw NotFound('import');
    if (!['VALIDATED', 'PARTIALLY_VALID'].includes(job.status)) throw new AppError('import.not_committable', 'Cet import ne peut pas être validé', 409);
    const rows = await this.prisma.importRow.findMany({ where: { jobId: id, status: 'VALID' }, orderBy: { rowNumber: 'asc' } });
    let imported = 0;
    for (const row of rows) {
      const m = row.mapped as unknown as Mapped;
      try {
        await this.prisma.$transaction(async (tx) => {
          const brand = m.brandName
            ? await tx.brand.upsert({ where: { slug: slugify(m.brandName) }, create: { name: m.brandName, slug: slugify(m.brandName) }, update: {} })
            : null;
          const uniqueSlug = async (locale: string, name: string) => {
            const base = slugify(name) || slugify(m.reference);
            let s = base;
            for (let i = 2; await tx.productTranslation.findFirst({ where: { locale, slug: s } }); i++) s = `${base}-${i}`;
            return s;
          };
          const translations = [{ locale: 'fr', name: m.name.fr, slug: await uniqueSlug('fr', m.name.fr), shortDescription: m.short.fr, description: m.description.fr }];
          if (m.name.es) translations.push({ locale: 'es', name: m.name.es, slug: await uniqueSlug('es', m.name.es), shortDescription: m.short.es, description: m.description.es });
          const p = await tx.product.create({
            data: {
              reference: m.reference, categoryId: m.categoryId, brandId: brand?.id, status: 'DRAFT', fulfillmentMode: m.mode as never,
              translations: { create: translations },
              variants: { create: { sku: m.sku, priceAmount: m.priceAmount, isDefault: true, inventory: { create: { quantity: 0 } } } },
              images: { create: m.imageUrls.map((url, position) => ({ url, position })) },
            },
            include: { variants: true },
          });
          if (job.supplierId) {
            await tx.productSource.create({ data: { productId: p.id, supplierId: job.supplierId, externalReference: m.supplierReference, costAmount: m.costAmount, currency: 'EUR', mode: m.mode as never, isPrimary: true, syncStatus: 'imported', lastSyncedAt: new Date() } });
          }
          if (m.stock && m.stock > 0) {
            await tx.inventory.update({ where: { variantId: p.variants[0]!.id }, data: { quantity: m.stock } });
            await tx.stockMovement.create({ data: { variantId: p.variants[0]!.id, type: 'RECEIPT', quantity: m.stock, reference: `IMPORT-${id.slice(0, 8)}`, actorId, note: 'Stock initial importé' } });
          }
          await rebuildSearchText(tx, p.id);
          await tx.importRow.update({ where: { id: row.id }, data: { status: 'IMPORTED', productId: p.id } });
        });
        imported++;
      } catch (e) {
        await this.prisma.importRow.update({ where: { id: row.id }, data: { status: 'INVALID', errors: [`import.failed: ${(e as Error).message.slice(0, 200)}`] } });
      }
    }
    await this.prisma.importJob.update({ where: { id }, data: { status: 'PUBLISHED', importedRows: imported, completedAt: new Date() } });
    await this.audit.log({ actorId, action: 'import.commit', entity: 'import', entityId: id, metadata: { imported } });
    return this.get(id);
  }

  async cancel(id: string, actorId: string) {
    await this.prisma.importJob.update({ where: { id }, data: { status: 'CANCELLED' } });
    await this.audit.log({ actorId, action: 'import.cancel', entity: 'import', entityId: id });
  }
}
