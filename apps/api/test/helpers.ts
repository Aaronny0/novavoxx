import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { vi } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://nivora:nivora_dev@localhost:54329/nivora_test';
process.env.JWT_ACCESS_SECRET ??= 'test-secret-test-secret-test-secret-123';
process.env.CORS_ORIGINS = 'http://localhost:3000';
process.env.PAYMENT_PROVIDERS = 'test';
process.env.PAYMENT_TEST_WEBHOOK_SECRET = 'test-webhook-secret';
// Jamais d'envoi réel pendant les tests, même si le .env local configure le SMTP.
process.env.MAIL_TRANSPORT = 'log';
process.env.ALLOWED_ADMIN_EMAILS = 'owner@test.local';

let app: INestApplication | undefined;

export async function getApp() {
  if (app) return app;
  const { createApp } = await import('../src/main');
  app = await createApp();
  await app.init();
  return app;
}

export const ORIGIN = 'http://localhost:3000';

/** Agent HTTP avec cookies persistants (session navigateur simulée). */
export async function agent() {
  const a = request.agent((await getApp()).getHttpServer());
  return a;
}

export const api = (p: string) => `/api/v1${p}`;

export async function registerCustomer(a: Awaited<ReturnType<typeof agent>>) {
  const email = `t-${randomUUID().slice(0, 8)}@test.local`;
  const res = await a.post(api('/auth/register')).set('Origin', ORIGIN).send({ email, password: 'Motdepasse2026', firstName: 'Test', lastName: 'Client', locale: 'fr' });
  if (res.status !== 201) throw new Error(`register ${res.status} ${JSON.stringify(res.body)}`);
  return email;
}

export async function loginOwner(a: Awaited<ReturnType<typeof agent>>) {
  await login(a, 'owner@test.local', 'OwnerTest2026-secure');
  const code = await requestAdminCode(a);
  const res = await a.post(api('/auth/admin-code/verify')).set('Origin', ORIGIN).send({ code });
  if (res.status !== 204) throw new Error(`admin code ${res.status} ${JSON.stringify(res.body)}`);
}

export async function login(a: Awaited<ReturnType<typeof agent>>, email: string, password: string) {
  const res = await a.post(api('/auth/login')).set('Origin', ORIGIN).send({ email, password });
  if (res.status !== 200) throw new Error(`login ${res.status}`);
}

/** Demande un code d'accès admin et le lit dans l'e-mail envoyé (transport log). */
export async function requestAdminCode(a: Awaited<ReturnType<typeof agent>>): Promise<string> {
  const { MailService } = await import('../src/modules/mail/mail.service');
  const spy = vi.spyOn((await getApp()).get(MailService), 'send');
  try {
    const res = await a.post(api('/auth/admin-code')).set('Origin', ORIGIN);
    if (res.status !== 204) throw new Error(`admin code request ${res.status} ${JSON.stringify(res.body)}`);
    const call = spy.mock.calls.find((c) => c[1] === 'admin_code');
    if (!call) throw new Error('aucun e-mail admin_code envoyé');
    return String(call[3].code);
  } finally {
    spy.mockRestore();
  }
}
