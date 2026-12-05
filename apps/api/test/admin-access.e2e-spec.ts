/**
 * Accès au back-office : liste ALLOWED_ADMIN_EMAILS + code à usage unique envoyé par e-mail.
 */
import { randomUUID } from 'node:crypto';
import * as argon2 from 'argon2';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/database';
import { agent, api, getApp, login, ORIGIN, requestAdminCode } from './helpers';

let prisma: PrismaService;

beforeAll(async () => {
  prisma = (await getApp()).get(PrismaService);
});
afterAll(async () => {
  await (await getApp()).close();
});

const ownerAgent = async () => {
  const a = await agent();
  await login(a, 'owner@test.local', 'OwnerTest2026-secure');
  return a;
};
const verify = (a: Awaited<ReturnType<typeof agent>>, code: string) => a.post(api('/auth/admin-code/verify')).set('Origin', ORIGIN).send({ code });
const wrong = (code: string) => (code === '000000' ? '111111' : '000000');

describe('Accès au back-office', () => {
  it('un compte d’équipe hors ALLOWED_ADMIN_EMAILS est refusé, sans e-mail envoyé', async () => {
    const email = `staff-${randomUUID().slice(0, 8)}@test.local`;
    const owner = await prisma.role.findFirstOrThrow({ where: { key: 'owner' } });
    await prisma.user.create({ data: { email, firstName: 'S', lastName: 'T', isStaff: true, passwordHash: await argon2.hash('StaffTest2026-secure'), roles: { create: { roleId: owner.id } } } });
    const a = await agent();
    await login(a, email, 'StaffTest2026-secure');
    expect((await a.get(api('/auth/admin-access'))).body).toEqual({ allowed: false, verified: false });
    const res = await a.get(api('/admin/products'));
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('auth.admin_not_allowed');
    expect((await a.post(api('/auth/admin-code')).set('Origin', ORIGIN)).status).toBe(403);
  });

  it('sans code, l’API d’administration répond 403 admin_code_required', async () => {
    const a = await ownerAgent();
    expect((await a.get(api('/auth/admin-access'))).body).toEqual({ allowed: true, verified: false });
    const res = await a.get(api('/admin/products'));
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('auth.admin_code_required');
  });

  it('le code reçu par e-mail ouvre l’administration pour cette session', async () => {
    const a = await ownerAgent();
    const code = await requestAdminCode(a);
    expect(code).toMatch(/^\d{6}$/);
    expect((await verify(a, code)).status).toBe(204);
    expect((await a.get(api('/auth/admin-access'))).body).toEqual({ allowed: true, verified: true });
    expect((await a.get(api('/admin/products'))).status).toBe(200);
    // Code à usage unique.
    expect((await verify(a, code)).status).toBe(422);
  });

  it('mauvais code : 422 ; après 5 essais, même le bon code est refusé', async () => {
    const a = await ownerAgent();
    const code = await requestAdminCode(a);
    for (let i = 0; i < 5; i++) {
      const res = await verify(a, wrong(code));
      expect(res.status).toBe(422);
      expect(res.body.code).toBe('auth.admin_code_invalid');
    }
    const res = await verify(a, code);
    expect(res.status).toBe(422);
    expect((await a.get(api('/admin/products'))).status).toBe(403);
  });

  it('un code expiré est refusé', async () => {
    const a = await ownerAgent();
    const code = await requestAdminCode(a);
    await prisma.session.updateMany({ where: { adminCodeHash: { not: null } }, data: { adminCodeExpiresAt: new Date(Date.now() - 1000) } });
    const res = await verify(a, code);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('auth.admin_code_expired');
  });
});
