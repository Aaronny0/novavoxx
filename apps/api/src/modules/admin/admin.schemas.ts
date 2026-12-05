import { z } from 'zod';

const locale = z.enum(['fr', 'es']);
const i18nText = z.object({ fr: z.string().max(500).optional(), es: z.string().max(500).optional() });
const uuid = z.string().uuid();
const slug = z.string().trim().min(1).max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
/** URL de média : absolue http(s) ou chemin servi par la boutique (« /demo/... », « /media/... »). */
const mediaUrl = z.string().trim().max(1000).refine((v) => /^https?:\/\/\S+$/.test(v) || /^\/[^/\s]\S*$/.test(v),'URL de média invalide');
const code = z.string().trim().min(1).max(60).regex(/^[a-z0-9_]+$/);

export const adminListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  q: z.string().trim().max(120).optional(),
  status: z.string().max(40).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
export type AdminListQuery = z.infer<typeof adminListQuery>;

export const productUpsertSchema = z.object({
  reference: z.string().trim().min(1).max(60),
  categoryId: uuid,
  brandId: uuid.nullable().optional(),
  fulfillmentMode: z.enum(['STOCKED', 'MADE_TO_ORDER', 'DROPSHIP', 'HYBRID']).default('STOCKED'),
  taxCategory: z.string().max(40).default('standard'),
  translations: z.array(z.object({
    locale,
    name: z.string().trim().min(1).max(200),
    slug: slug.optional(),
    shortDescription: z.string().max(600).optional(),
    description: z.string().max(20_000).optional(),
    seoTitle: z.string().max(70).optional(),
    seoDescription: z.string().max(170).optional(),
  })).min(1),
  attributes: z.array(z.object({
    attributeId: uuid,
    optionIds: z.array(uuid).optional(),
    valueText: z.string().max(500).optional(),
    valueI18n: i18nText.optional(),
    valueNumber: z.number().optional(),
    valueBoolean: z.boolean().optional(),
    valueDate: z.coerce.date().optional(),
  })).default([]),
  variants: z.array(z.object({
    id: uuid.optional(),
    sku: z.string().trim().min(1).max(80),
    priceAmount: z.number().int().min(0),
    weightGrams: z.number().int().min(0).optional(),
    isDefault: z.boolean().default(false),
    status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).default('PUBLISHED'),
    fulfillmentMode: z.enum(['STOCKED', 'MADE_TO_ORDER', 'DROPSHIP', 'HYBRID']).nullable().optional(),
    alertThreshold: z.number().int().min(0).max(100_000).optional(),
    axes: z.array(z.object({ attributeId: uuid, optionId: uuid })).default([]),
  })).min(1).max(200).refine((vs) => vs.filter((v) => v.isDefault).length <= 1, 'Une seule variante par défaut'),
  images: z.array(z.object({
    url: mediaUrl,
    alt: i18nText.optional(),
    variantSku: z.string().max(80).optional(),
    kind: z.enum(['image', 'video']).default('image'),
  })).max(40).default([]),
});
export type ProductUpsert = z.infer<typeof productUpsertSchema>;

export const categorySchema = z.object({
  code,
  parentId: uuid.nullable().optional(),
  imageUrl: mediaUrl.nullable().optional(),
  icon: z.string().max(60).nullable().optional(),
  position: z.number().int().default(0),
  status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).default('ACTIVE'),
  showOnHome: z.boolean().default(false),
  translations: z.array(z.object({ locale, name: z.string().trim().min(1).max(120), slug: slug.optional(), description: z.string().max(2000).optional(), seoTitle: z.string().max(70).optional(), seoDescription: z.string().max(170).optional() })).min(1),
  attributes: z.array(z.object({ attributeId: uuid, isRequired: z.boolean().default(false), position: z.number().int().default(0) })).default([]),
});

export const attributeSchema = z.object({
  code,
  dataType: z.enum(['TEXT', 'NUMBER', 'BOOLEAN', 'DATE', 'OPTION', 'MULTI_OPTION', 'MEASURE']),
  unit: z.string().max(20).nullable().optional(),
  isFilterable: z.boolean().default(false),
  isComparable: z.boolean().default(true),
  isVariantAxis: z.boolean().default(false),
  position: z.number().int().default(0),
  translations: z.array(z.object({ locale, name: z.string().trim().min(1).max(80) })).min(1),
  options: z.array(z.object({ id: uuid.optional(), code: z.string().trim().min(1).max(60).regex(/^[a-z0-9_-]+$/), swatch: z.string().max(20).nullable().optional(), position: z.number().int().default(0), labels: i18nText })).default([]),
});

export const brandSchema = z.object({ name: z.string().trim().min(1).max(120), slug, logoUrl: mediaUrl.nullable().optional(), status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).default('ACTIVE') });

export const stockAdjustSchema = z.object({
  variantId: uuid,
  delta: z.number().int().min(-1_000_000).max(1_000_000).refine((v) => v !== 0),
  type: z.enum(['RECEIPT', 'ADJUSTMENT', 'CORRECTION']),
  note: z.string().max(500).optional(),
  reference: z.string().max(80).optional(),
});
export const thresholdSchema = z.object({ alertThreshold: z.number().int().min(0).max(100_000) });

export const supplierSchema = z.object({
  name: z.string().trim().min(1).max(160),
  countryCode: z.string().length(2).toUpperCase().nullable().optional(),
  contactName: z.string().max(120).nullable().optional(),
  email: z.string().email().nullable().optional(),
  phone: z.string().max(40).nullable().optional(),
  website: z.string().url().nullable().optional(),
  currency: z.string().length(3).toUpperCase().default('EUR'),
  leadTimeDays: z.number().int().min(0).max(365).nullable().optional(),
  terms: z.string().max(4000).nullable().optional(),
  internalNotes: z.string().max(4000).nullable().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).default('ACTIVE'),
});
export const sourceSchema = z.object({
  productId: uuid,
  variantId: uuid.nullable().optional(),
  supplierId: uuid,
  externalReference: z.string().max(120).nullable().optional(),
  costAmount: z.number().int().min(0).nullable().optional(),
  currency: z.string().length(3).toUpperCase(),
  mode: z.enum(['STOCKED', 'MADE_TO_ORDER', 'DROPSHIP', 'HYBRID']),
  isPrimary: z.boolean().default(false),
  sourceAvailability: z.number().int().min(0).nullable().optional(),
});

export const importUploadSchema = z.object({ fileName: z.string().max(200), content: z.string().min(1).max(5_000_000), supplierId: uuid.optional(), delimiter: z.enum([',', ';', '\t']).default(',') });

export const orderTransitionSchema = z.object({ to: z.enum(['PROCESSING', 'SHIPPED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED']), note: z.string().max(1000).optional() });
export const orderNoteSchema = z.object({ body: z.string().trim().min(1).max(4000) });
export const shipmentSchema = z.object({ carrier: z.string().trim().min(1).max(80), trackingNumber: z.string().trim().max(120).optional(), trackingUrl: z.string().url().optional() });
export const shipmentEventSchema = z.object({ status: z.enum(['SHIPPED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'EXCEPTION', 'RETURNED']), description: z.string().max(500).optional(), location: z.string().max(200).optional(), occurredAt: z.coerce.date() });
export const refundSchema = z.object({ paymentId: uuid, amount: z.number().int().min(1), reason: z.string().max(500).optional() });
export const returnTransitionSchema = z.object({ to: z.enum(['APPROVED', 'REJECTED', 'RECEIVED', 'INSPECTED', 'REFUNDED', 'REPLACED', 'CLOSED']), note: z.string().max(1000).optional() });

export const promotionSchema = z.object({
  name: z.string().trim().min(1).max(160),
  translations: z.object({ fr: z.object({ label: z.string().max(120), description: z.string().max(1000).optional() }).optional(), es: z.object({ label: z.string().max(120), description: z.string().max(1000).optional() }).optional() }),
  code: z.string().trim().toUpperCase().min(3).max(40).regex(/^[A-Z0-9_-]+$/).nullable().optional(),
  type: z.enum(['PERCENTAGE', 'FIXED_AMOUNT', 'FREE_SHIPPING']),
  scope: z.enum(['ORDER', 'PRODUCT', 'CATEGORY']),
  value: z.number().int().min(0),
  currency: z.string().length(3).toUpperCase().nullable().optional(),
  minSubtotal: z.number().int().min(0).nullable().optional(),
  minQuantity: z.number().int().min(1).nullable().optional(),
  usageLimit: z.number().int().min(1).nullable().optional(),
  usageLimitPerUser: z.number().int().min(1).nullable().optional(),
  stackable: z.boolean().default(false),
  priority: z.number().int().default(0),
  isFlashSale: z.boolean().default(false),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().nullable().optional(),
  status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).default('ACTIVE'),
  productIds: z.array(uuid).max(5000).default([]),
  categoryIds: z.array(uuid).max(500).default([]),
}).superRefine((p, ctx) => {
  if (p.type === 'PERCENTAGE' && (p.value < 1 || p.value > 10_000)) ctx.addIssue({ code: 'custom', path: ['value'], message: 'Pourcentage entre 0,01 % et 100 % (en points de base)' });
  if (p.endsAt && p.endsAt <= p.startsAt) ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'La fin doit être postérieure au début' });
  if (p.scope === 'PRODUCT' && p.productIds.length === 0) ctx.addIssue({ code: 'custom', path: ['productIds'], message: 'Au moins un produit' });
  if (p.scope === 'CATEGORY' && p.categoryIds.length === 0) ctx.addIssue({ code: 'custom', path: ['categoryIds'], message: 'Au moins une catégorie' });
  if (p.isFlashSale && !p.endsAt) ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'Une vente flash doit avoir une date de fin' });
});

export const campaignSchema = z.object({
  key: code, season: z.string().max(40).nullable().optional(),
  translations: z.record(locale, z.object({ eyebrow: z.string().max(80).optional(), title: z.string().max(140), description: z.string().max(400).optional(), primaryLabel: z.string().max(40), secondaryLabel: z.string().max(40).optional(), imageAlt: z.string().max(200) })),
  imageUrl: mediaUrl, primaryUrl: z.string().max(300), secondaryUrl: z.string().max(300).nullable().optional(),
  theme: z.enum(['arctic', 'spring', 'summer', 'autumn']).default('arctic'), position: z.number().int().default(0),
  status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).default('INACTIVE'),
  startsAt: z.coerce.date().nullable().optional(), endsAt: z.coerce.date().nullable().optional(),
});
export const sectionSchema = z.object({
  key: code, source: z.enum(['BEST_SELLERS', 'NEW_ARRIVALS', 'PROMOTIONS', 'TRENDING', 'TOP_RATED', 'COLLECTION', 'MANUAL']),
  translations: z.record(locale, z.object({ title: z.string().max(120), subtitle: z.string().max(240).optional() })),
  collectionId: uuid.nullable().optional(), productIds: z.array(uuid).max(48).default([]), maxItems: z.number().int().min(1).max(24).default(8),
  position: z.number().int().default(0), isVisible: z.boolean().default(true), startsAt: z.coerce.date().nullable().optional(), endsAt: z.coerce.date().nullable().optional(),
});
export const announcementSchema = z.object({ translations: z.record(locale, z.object({ text: z.string().max(200) })), linkUrl: z.string().max(300).nullable().optional(), position: z.number().int().default(0), isActive: z.boolean().default(true), startsAt: z.coerce.date().nullable().optional(), endsAt: z.coerce.date().nullable().optional() });
export const collectionSchema = z.object({ slug, imageUrl: mediaUrl.nullable().optional(), status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).default('ACTIVE'), position: z.number().int().default(0), translations: z.record(locale, z.object({ name: z.string().max(120), description: z.string().max(1000).optional() })), productIds: z.array(uuid).max(500).default([]) });
export const pageSchema = z.object({ key: code, isPublished: z.boolean().default(false), translations: z.record(locale, z.object({ slug, title: z.string().max(160), body: z.string().max(100_000) })) });
export const reviewModerationSchema = z.object({ status: z.enum(['APPROVED', 'REJECTED']).optional(), adminReply: z.string().max(2000).nullable().optional() });
export const synonymSchema = z.object({ terms: z.array(z.string().trim().min(1).max(60)).min(2).max(20) });

export const marketSchema = z.object({
  code: z.string().toUpperCase().regex(/^[A-Z0-9_-]{2,20}$/), name: z.string().max(80), countryCodes: z.array(z.string().length(2).toUpperCase()).min(1),
  displayCurrency: z.string().length(3).toUpperCase(), transactionCurrency: z.string().length(3).toUpperCase(), defaultLocale: locale, locales: z.array(locale).min(1),
  timezone: z.string().max(60), pricesIncludeTax: z.boolean(), status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']), isDefault: z.boolean().default(false),
  taxRates: z.array(z.object({ taxCategory: z.string().max(40), name: z.string().max(80), rateBps: z.number().int().min(0).max(10_000) })).default([]),
});
export const rateSchema = z.object({ base: z.string().length(3).toUpperCase(), quote: z.string().length(3).toUpperCase(), rate: z.number().positive(), source: z.string().min(2).max(120), effectiveAt: z.coerce.date() });
export const zoneSchema = z.object({ marketId: uuid, name: z.string().max(120), countryCodes: z.array(z.string().length(2).toUpperCase()).min(1), status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).default('ACTIVE') });
export const methodSchema = z.object({ zoneId: uuid, code, carrier: z.string().max(80), translations: z.record(locale, z.object({ name: z.string().max(120) })), priceAmount: z.number().int().min(0), currency: z.string().length(3).toUpperCase(), freeOverAmount: z.number().int().min(0).nullable().optional(), minDays: z.number().int().min(0), maxDays: z.number().int().min(0), trackingUrlTemplate: z.string().max(400).nullable().optional(), status: z.enum(['ACTIVE', 'INACTIVE', 'ARCHIVED']).default('ACTIVE'), position: z.number().int().default(0) }).refine((m) => m.maxDays >= m.minDays, { path: ['maxDays'] });
export const settingSchema = z.object({ value: z.unknown() });
export const staffSchema = z.object({ email: z.string().email().toLowerCase(), firstName: z.string().max(80), lastName: z.string().max(80), roleKeys: z.array(z.string()).min(1), temporaryPassword: z.string().min(12).max(128) });
export const staffRolesSchema = z.object({ roleKeys: z.array(z.string()).min(0), status: z.enum(['ACTIVE', 'SUSPENDED']).optional() });
export const roleSchema = z.object({ key: code, name: z.string().max(80), description: z.string().max(300).optional(), permissions: z.array(z.string()).min(1) });
export const customerStatusSchema = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']) });
