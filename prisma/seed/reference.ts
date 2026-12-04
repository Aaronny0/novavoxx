/**
 * Données de RÉFÉRENCE — sûres pour tous les environnements (y compris production) :
 * permissions, rôles initiaux, compte propriétaire, devise de référence.
 */
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import * as argon2 from 'argon2';
import { DEFAULT_ROLES, PERMISSIONS } from '../../packages/shared/src/permissions';
import { prisma } from './client';

export async function seedReference() {
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await prisma.permission.upsert({ where: { key }, create: { key, description }, update: { description } });
  }
  const perms = new Map((await prisma.permission.findMany()).map((p) => [p.key, p.id]));
  for (const [key, def] of Object.entries(DEFAULT_ROLES)) {
    const role = await prisma.role.upsert({ where: { key }, create: { key, name: def.name, isSystem: true }, update: { name: def.name } });
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({ data: def.permissions.map((p) => ({ roleId: role.id, permissionId: perms.get(p)! })) });
  }

  await prisma.setting.upsert({ where: { key: 'catalog.currency' }, create: { key: 'catalog.currency', value: 'EUR' }, update: {} });
  await prisma.setting.upsert({ where: { key: 'compare.max' }, create: { key: 'compare.max', value: 4 }, update: {} });

  const email = (process.env.SEED_OWNER_EMAIL ?? 'owner@novavox.local').toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (!existing) {
    const password = process.env.SEED_OWNER_PASSWORD ?? `Nv-${randomBytes(9).toString('base64url')}7`;
    const owner = await prisma.role.findUniqueOrThrow({ where: { key: 'owner' } });
    await prisma.user.create({
      data: { email, firstName: 'Propriétaire', lastName: 'NOVAVOX', isStaff: true, emailVerifiedAt: new Date(), passwordHash: await argon2.hash(password, { type: argon2.argon2id }), roles: { create: { roleId: owner.id } } },
    });
    if (!process.env.SEED_OWNER_PASSWORD) {
      writeFileSync('.seed-credentials.local', `Compte propriétaire NOVAVOX (généré par le seed — changez le mot de passe)\nemail: ${email}\npassword: ${password}\n`);
      console.log(`Compte propriétaire créé : ${email} — mot de passe écrit dans .seed-credentials.local`);
    }
  }
  console.log('✓ Données de référence');
}
