import { z } from 'zod';
import { isOutsideIvaTerritory, isSpanishPostalCode, isSpanishProvince, isSpanishTaxId, normalizeTaxId, provinceFromPostalCode } from './spain';

/** Schémas de validation partagés entre l'API (validation serveur) et la boutique (formulaires). */

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const passwordSchema = z
  .string()
  .min(8, 'password.min')
  .max(128)
  .regex(/[A-Za-z]/, 'password.letter')
  .regex(/[0-9]/, 'password.digit');

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  locale: z.enum(['fr', 'es']).default('fr'),
  marketingOptIn: z.boolean().default(false),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema });
export const forgotPasswordSchema = z.object({ email: emailSchema });
/** Mot de passe oublié : code à 6 chiffres reçu par e-mail. */
export const resetPasswordSchema = z.object({ email: emailSchema, code: z.string().trim().regex(/^\d{6}$/, 'code.digits'), newPassword: passwordSchema });

/** Téléphone international E.164 (+ indicatif). */
export const phoneSchema = z.string().trim().regex(/^\+[1-9]\d{6,14}$/, 'phone.e164');

/**
 * Règles d'une adresse en Espagne : code postal à 5 chiffres, province cohérente avec le code postal,
 * identifiant fiscal (DNI / NIE / NIF) valide. Les messages sont des clés traduites par la boutique.
 */
export function checkSpanishAddress(a: { countryCode?: string; postalCode?: string; region?: string; taxId?: string }, ctx: z.RefinementCtx) {
  if ((a.countryCode ?? '').toUpperCase() !== 'ES') return;
  if (!isSpanishPostalCode(a.postalCode)) ctx.addIssue({ code: 'custom', path: ['postalCode'], message: 'postal.es' });
  else {
    const expected = provinceFromPostalCode(a.postalCode);
    if (!a.region || !isSpanishProvince(a.region)) ctx.addIssue({ code: 'custom', path: ['region'], message: 'region.es' });
    else if (expected && a.region.trim() !== expected) ctx.addIssue({ code: 'custom', path: ['region'], message: 'region.mismatch' });
  }
  if (!isSpanishTaxId(a.taxId)) ctx.addIssue({ code: 'custom', path: ['taxId'], message: 'taxId.es' });
}

/** Livraison refusée aux Canaries, à Ceuta et à Melilla (hors IVA, formalités douanières). */
export function checkDeliveryTerritory(a: { countryCode?: string; postalCode?: string } | undefined, ctx: z.RefinementCtx, path: string[]) {
  if (a && (a.countryCode ?? '').toUpperCase() === 'ES' && isOutsideIvaTerritory(a.postalCode)) {
    ctx.addIssue({ code: 'custom', path: [...path, 'postalCode'], message: 'territory.es' });
  }
}

export const addressSchema = z.object({
  label: z.string().trim().max(60).optional(),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  company: z.string().trim().max(120).optional(),
  countryCode: z.string().trim().length(2).toUpperCase(),
  region: z.string().trim().max(120).optional(),
  city: z.string().trim().min(1).max(120),
  postalCode: z.string().trim().max(20).optional(),
  street: z.string().trim().min(1).max(200),
  streetNo: z.string().trim().max(20).optional(),
  line2: z.string().trim().max(200).optional(),
  phone: phoneSchema,
  /** DNI, NIE ou NIF : obligatoire pour une adresse en Espagne (facture, transporteur). */
  taxId: z
    .string()
    .trim()
    .max(20)
    .transform((v) => normalizeTaxId(v))
    .optional(),
  isDefault: z.boolean().optional(),
}).superRefine(checkSpanishAddress);
export type AddressInput = z.infer<typeof addressSchema>;

export const profileSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  phone: phoneSchema.optional().or(z.literal('').transform(() => undefined)),
  countryCode: z.string().length(2).toUpperCase().optional(),
  locale: z.enum(['fr', 'es']),
  marketingOptIn: z.boolean(),
});

export const cartItemSchema = z.object({
  variantId: z.string().uuid(),
  quantity: z.number().int().min(1).max(999),
});
export const cartQuantitySchema = z.object({ quantity: z.number().int().min(0).max(999) });
export const cartPromoSchema = z.object({ code: z.string().trim().toUpperCase().min(2).max(40) });

export const checkoutSchema = z.object({
  email: emailSchema,
  locale: z.enum(['fr', 'es']),
  shippingAddress: addressSchema,
  billingAddress: addressSchema.optional(),
  shippingMethodId: z.string().uuid(),
  paymentProvider: z.string().min(1).max(40),
  acceptTerms: z.literal(true),
}).superRefine((v, ctx) => checkDeliveryTerritory(v.shippingAddress, ctx, ['shippingAddress']));
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional(),
  comment: z.string().trim().min(10).max(4000),
  locale: z.enum(['fr', 'es']),
});

export const contactSchema = z.object({
  lastName: z.string().trim().min(1).max(80),
  firstName: z.string().trim().min(1).max(80),
  email: emailSchema,
  /** Saisie libre (formats locaux acceptés) : chiffres, espaces, +, -, (), points. */
  phone: z.string().trim().regex(/^\+?[0-9 ().-]{6,20}$/, 'phone.format'),
  message: z.string().trim().min(10).max(5000),
});
export type ContactInput = z.infer<typeof contactSchema>;

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(24),
});
