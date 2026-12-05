import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const base = { DATABASE_URL: 'postgresql://u:p@localhost:5432/db', JWT_ACCESS_SECRET: 'x'.repeat(32) };

describe('parseEnv', () => {
  it('MAIL_TRANSPORT=smtp exige l’hôte et les identifiants SMTP', () => {
    expect(() => parseEnv({ ...base, MAIL_TRANSPORT: 'smtp' })).toThrow(/SMTP_HOST/);
  });

  it('MAIL_TRANSPORT=smtp complet : port numérique, TLS et expéditeur par défaut', () => {
    const e = parseEnv({ ...base, MAIL_TRANSPORT: 'smtp', SMTP_HOST: 'smtp.example.com', SMTP_PORT: '465', SMTP_SECURE: 'true', SMTP_USER: 'shop@example.com', SMTP_PASSWORD: 'secret' });
    expect(e).toMatchObject({ SMTP_PORT: 465, SMTP_SECURE: true, MAIL_FROM: 'NOVAVOX <shop@example.com>' });
  });

  it('ALLOWED_ADMIN_EMAILS : liste normalisée (minuscules, espaces, vides ignorés)', () => {
    expect(parseEnv({ ...base, ALLOWED_ADMIN_EMAILS: ' Admin@Example.com, ,ops@example.com ' }).ALLOWED_ADMIN_EMAILS).toEqual(['admin@example.com', 'ops@example.com']);
  });

  it('ALLOWED_ADMIN_EMAILS absent : liste vide (aucun accès admin)', () => {
    expect(parseEnv(base).ALLOWED_ADMIN_EMAILS).toEqual([]);
  });
});
