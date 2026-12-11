import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().url(),
  API_PORT: z.coerce.number().default(4000),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).default(900),
  REFRESH_TTL_DAYS: z.coerce.number().int().min(1).default(30),
  COOKIE_SECURE: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  COOKIE_DOMAIN: z.string().optional().transform((v) => (v ? v : undefined)),
  PAYMENT_PROVIDERS: z.string().default('test'),
  PAYMENT_TEST_WEBHOOK_SECRET: z.string().min(8).default('dev-webhook-secret-change-me'),
  STOREFRONT_URL: z.string().url().default('http://localhost:3000'),
  MAIL_TRANSPORT: z.enum(['log', 'smtp']).default('log'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_SECURE: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  /** Expéditeur affiché ; par défaut « NOVAVOX <SMTP_USER> » (Gmail impose l'adresse authentifiée). */
  MAIL_FROM: z.string().optional(),
  /** Seuls ces e-mails peuvent ouvrir le back-office (séparés par des virgules). Vide = aucun accès admin. */
  ALLOWED_ADMIN_EMAILS: z.string().default('').transform((v) => v.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)),
  /** Identifiant client OAuth (Google Cloud). Vide = connexion Google non proposée. */
  GOOGLE_CLIENT_ID: z.string().optional().transform((v) => (v ? v : undefined)),
  /** Notifications push du back-office (PWA) : paire de clés VAPID. Vides = pas de push, alertes visibles dans l'admin seulement. */
  VAPID_PUBLIC_KEY: z.string().optional().transform((v) => (v ? v : undefined)),
  VAPID_PRIVATE_KEY: z.string().optional().transform((v) => (v ? v : undefined)),
  VAPID_SUBJECT: z.string().default('mailto:admin@novavox.local'),
  NOVAVOX_ENV: z.enum(['development', 'staging', 'production']).default('development'),
}).superRefine((e, ctx) => {
  if (e.MAIL_TRANSPORT !== 'smtp') return;
  for (const k of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD'] as const) {
    if (!e[k]) ctx.addIssue({ code: 'custom', path: [k], message: 'obligatoire avec MAIL_TRANSPORT=smtp' });
  }
}).transform((e) => ({ ...e, MAIL_FROM: e.MAIL_FROM ?? (e.SMTP_USER ? `NOVAVOX <${e.SMTP_USER}>` : undefined) }));

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

/** Variables d'environnement validées au démarrage : l'API refuse de démarrer si la configuration est invalide. */
export function env(): Env {
  return (cached ??= parseEnv(process.env));
}

export function parseEnv(source: Record<string, string | undefined>): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Configuration invalide :\n${issues}`);
  }
  if (parsed.data.NODE_ENV === 'production') {
    if (!parsed.data.COOKIE_SECURE) throw new Error('COOKIE_SECURE doit être true en production');
    // Préproduction / démo hébergée (NOVAVOX_ENV=staging) : le paiement de test reste autorisé, jamais en production réelle.
    if (parsed.data.NOVAVOX_ENV !== 'staging' && parsed.data.PAYMENT_PROVIDERS.split(',').includes('test')) {
      throw new Error('Le prestataire de paiement "test" est interdit en production');
    }
  }
  return parsed.data;
}
