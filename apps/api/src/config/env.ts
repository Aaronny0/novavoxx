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
  MAIL_TRANSPORT: z.enum(['log']).default('log'),
  NOVAVOX_ENV: z.enum(['development', 'staging', 'production']).default('development'),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

/** Variables d'environnement validées au démarrage : l'API refuse de démarrer si la configuration est invalide. */
export function env(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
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
  cached = parsed.data;
  return cached;
}
