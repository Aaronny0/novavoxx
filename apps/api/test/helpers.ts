import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://nivora:nivora_dev@localhost:54329/nivora_test';
process.env.JWT_ACCESS_SECRET ??= 'test-secret-test-secret-test-secret-123';
process.env.CORS_ORIGINS = 'http://localhost:3000';
process.env.PAYMENT_PROVIDERS = 'test';
process.env.PAYMENT_TEST_WEBHOOK_SECRET = 'test-webhook-secret';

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
  const res = await a.post(api('/auth/login')).set('Origin', ORIGIN).send({ email: 'owner@test.local', password: 'OwnerTest2026-secure' });
  if (res.status !== 200) throw new Error(`owner login ${res.status}`);
}
