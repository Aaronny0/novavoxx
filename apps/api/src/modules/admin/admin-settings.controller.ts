import { Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import * as argon2 from 'argon2';
import type { z } from 'zod';
import { PERMISSIONS } from '@novavox/shared';
import { PrismaService, Prisma } from '../../database';
import { CurrentUser, RequirePermissions, type AuthUser } from '../../common/request-context';
import { ApiZodBody, ZBody, ZQuery } from '../../common/zod';
import { AppError, NotFound } from '../../common/errors';
import { paginate } from '../../common/pagination';
import { AuditService } from '../audit/audit.service';
import { MarketsService } from '../markets/markets.service';
import { adminListQuery, marketSchema, methodSchema, rateSchema, roleSchema, settingSchema, staffRolesSchema, staffSchema, zoneSchema, type AdminListQuery } from './admin.schemas';

/** Clés de configuration modifiables (liste blanche). */
const SETTING_KEYS = ['catalog.currency', 'compare.max', 'returns.policy', 'support.contact', 'payments.methods', 'legal.company'] as const;

@ApiTags('admin · configuration')
@Controller('admin')
export class AdminSettingsController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly markets: MarketsService) {}

  // ── Marchés & taxes ──
  @RequirePermissions('settings.write')
  @Get('markets')
  marketList() {
    return this.prisma.market.findMany({ include: { taxRates: true, zones: { include: { methods: true } } }, orderBy: { name: 'asc' } });
  }

  private async saveMarket(id: string | null, b: z.infer<typeof marketSchema>, actorId: string) {
    const { taxRates, ...data } = b;
    const m = await this.prisma.$transaction(async (tx) => {
      if (data.isDefault) await tx.market.updateMany({ data: { isDefault: false } });
      const saved = id ? await tx.market.update({ where: { id }, data }) : await tx.market.create({ data });
      await tx.taxRate.deleteMany({ where: { marketId: saved.id } });
      await tx.taxRate.createMany({ data: taxRates.map((t) => ({ ...t, marketId: saved.id })) });
      await this.audit.log({ actorId, action: id ? 'market.update' : 'market.create', entity: 'market', entityId: saved.id, metadata: b }, tx);
      return saved;
    });
    this.markets.invalidate();
    return m;
  }

  @RequirePermissions('settings.write')
  @Post('markets')
  @ApiZodBody(marketSchema)
  createMarket(@ZBody(marketSchema) b: z.infer<typeof marketSchema>, @CurrentUser() u: AuthUser) {
    return this.saveMarket(null, b, u.id);
  }

  @RequirePermissions('settings.write')
  @Put('markets/:id')
  @ApiZodBody(marketSchema)
  updateMarket(@Param('id', ParseUUIDPipe) id: string, @ZBody(marketSchema) b: z.infer<typeof marketSchema>, @CurrentUser() u: AuthUser) {
    return this.saveMarket(id, b, u.id);
  }

  // ── Taux de change (identifiés, datés, jamais modifiés : on en ajoute un nouveau) ──
  @RequirePermissions('settings.write')
  @Get('exchange-rates')
  rates() {
    return this.prisma.exchangeRate.findMany({ orderBy: { effectiveAt: 'desc' }, take: 200 });
  }

  @RequirePermissions('settings.write')
  @Post('exchange-rates')
  @ApiZodBody(rateSchema)
  async addRate(@ZBody(rateSchema) b: z.infer<typeof rateSchema>, @CurrentUser() u: AuthUser) {
    if (b.base === b.quote) throw new AppError('rate.same_currency', 'Devises identiques', 422);
    const r = await this.prisma.exchangeRate.create({ data: { ...b, rate: new Prisma.Decimal(b.rate), createdById: u.id } });
    await this.audit.log({ actorId: u.id, action: 'exchange_rate.create', entity: 'exchange_rate', entityId: r.id, metadata: b });
    return r;
  }

  // ── Livraison ──
  @RequirePermissions('settings.write')
  @Post('shipping/zones')
  @ApiZodBody(zoneSchema)
  async createZone(@ZBody(zoneSchema) b: z.infer<typeof zoneSchema>, @CurrentUser() u: AuthUser) {
    const z = await this.prisma.shippingZone.create({ data: b });
    await this.audit.log({ actorId: u.id, action: 'shipping_zone.create', entity: 'shipping_zone', entityId: z.id, metadata: b });
    return z;
  }

  @RequirePermissions('settings.write')
  @Put('shipping/zones/:id')
  @ApiZodBody(zoneSchema)
  async updateZone(@Param('id', ParseUUIDPipe) id: string, @ZBody(zoneSchema) b: z.infer<typeof zoneSchema>, @CurrentUser() u: AuthUser) {
    const z = await this.prisma.shippingZone.update({ where: { id }, data: b });
    await this.audit.log({ actorId: u.id, action: 'shipping_zone.update', entity: 'shipping_zone', entityId: id, metadata: b });
    return z;
  }

  @RequirePermissions('settings.write')
  @Post('shipping/methods')
  @ApiZodBody(methodSchema)
  async createMethod(@ZBody(methodSchema) b: z.infer<typeof methodSchema>, @CurrentUser() u: AuthUser) {
    const m = await this.prisma.shippingMethod.create({ data: { ...b, translations: b.translations as Prisma.InputJsonValue } });
    await this.audit.log({ actorId: u.id, action: 'shipping_method.create', entity: 'shipping_method', entityId: m.id, metadata: b });
    return m;
  }

  @RequirePermissions('settings.write')
  @Put('shipping/methods/:id')
  @ApiZodBody(methodSchema)
  async updateMethod(@Param('id', ParseUUIDPipe) id: string, @ZBody(methodSchema) b: z.infer<typeof methodSchema>, @CurrentUser() u: AuthUser) {
    const m = await this.prisma.shippingMethod.update({ where: { id }, data: { ...b, translations: b.translations as Prisma.InputJsonValue } });
    await this.audit.log({ actorId: u.id, action: 'shipping_method.update', entity: 'shipping_method', entityId: id, metadata: b });
    return m;
  }

  // ── Paramètres généraux ──
  @RequirePermissions('settings.write')
  @Get('settings')
  settings() {
    return this.prisma.setting.findMany({ where: { key: { in: [...SETTING_KEYS] } } });
  }

  @RequirePermissions('settings.write')
  @Put('settings/:key')
  @ApiZodBody(settingSchema)
  async setSetting(@Param('key') key: string, @ZBody(settingSchema) b: z.infer<typeof settingSchema>, @CurrentUser() u: AuthUser) {
    if (!(SETTING_KEYS as readonly string[]).includes(key)) throw NotFound('setting');
    const s = await this.prisma.setting.upsert({ where: { key }, create: { key, value: b.value as Prisma.InputJsonValue }, update: { value: b.value as Prisma.InputJsonValue } });
    this.markets.invalidate();
    await this.audit.log({ actorId: u.id, action: 'setting.update', entity: 'setting', entityId: key, metadata: { value: b.value } });
    return s;
  }

  // ── Administrateurs, rôles, permissions ──
  @RequirePermissions('admins.manage')
  @Get('permissions')
  permissions() {
    return Object.entries(PERMISSIONS).map(([key, description]) => ({ key, description }));
  }

  @RequirePermissions('admins.manage')
  @Get('roles')
  roles() {
    return this.prisma.role.findMany({ include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } }, orderBy: { name: 'asc' } });
  }

  @RequirePermissions('admins.manage')
  @Post('roles')
  @ApiZodBody(roleSchema)
  async saveRole(@ZBody(roleSchema) b: z.infer<typeof roleSchema>, @CurrentUser() u: AuthUser) {
    const unknown = b.permissions.filter((p) => !(p in PERMISSIONS));
    if (unknown.length) throw new AppError('role.unknown_permission', `Permissions inconnues : ${unknown.join(', ')}`, 422);
    const existing = await this.prisma.role.findUnique({ where: { key: b.key } });
    if (existing?.key === 'owner') throw new AppError('role.owner_locked', 'Le rôle Propriétaire n’est pas modifiable', 409);
    const role = await this.prisma.$transaction(async (tx) => {
      const r = await tx.role.upsert({ where: { key: b.key }, create: { key: b.key, name: b.name, description: b.description }, update: { name: b.name, description: b.description } });
      await tx.rolePermission.deleteMany({ where: { roleId: r.id } });
      const perms = await tx.permission.findMany({ where: { key: { in: b.permissions } } });
      await tx.rolePermission.createMany({ data: perms.map((p) => ({ roleId: r.id, permissionId: p.id })) });
      await this.audit.log({ actorId: u.id, action: 'role.save', entity: 'role', entityId: r.id, metadata: b }, tx);
      return r;
    });
    return role;
  }

  @RequirePermissions('admins.manage')
  @Get('staff')
  staff() {
    return this.prisma.user.findMany({ where: { isStaff: true }, select: { id: true, email: true, firstName: true, lastName: true, status: true, createdAt: true, roles: { select: { role: { select: { key: true, name: true } } } } }, orderBy: { createdAt: 'asc' } });
  }

  @RequirePermissions('admins.manage')
  @Post('staff')
  @ApiZodBody(staffSchema)
  async createStaff(@ZBody(staffSchema) b: z.infer<typeof staffSchema>, @CurrentUser() u: AuthUser) {
    const roles = await this.prisma.role.findMany({ where: { key: { in: b.roleKeys } } });
    if (roles.length !== b.roleKeys.length) throw new AppError('staff.unknown_role', 'Rôle inconnu', 422);
    if (roles.some((r) => r.key === 'owner')) throw new AppError('staff.owner_forbidden', 'Le rôle Propriétaire ne peut pas être attribué ici', 403);
    const user = await this.prisma.user.upsert({
      where: { email: b.email },
      create: { email: b.email, firstName: b.firstName, lastName: b.lastName, isStaff: true, passwordHash: await argon2.hash(b.temporaryPassword, { type: argon2.argon2id }), roles: { create: roles.map((r) => ({ roleId: r.id })) } },
      update: { isStaff: true, roles: { deleteMany: {}, create: roles.map((r) => ({ roleId: r.id })) } },
    });
    await this.audit.log({ actorId: u.id, action: 'staff.create', entity: 'user', entityId: user.id, metadata: { email: b.email, roles: b.roleKeys } });
    return { id: user.id, email: user.email };
  }

  @RequirePermissions('admins.manage')
  @Put('staff/:id')
  @ApiZodBody(staffRolesSchema)
  async updateStaff(@Param('id', ParseUUIDPipe) id: string, @ZBody(staffRolesSchema) b: z.infer<typeof staffRolesSchema>, @CurrentUser() u: AuthUser) {
    if (id === u.id) throw new AppError('staff.self_edit', 'Vous ne pouvez pas modifier vos propres droits', 403);
    const target = await this.prisma.user.findUnique({ where: { id }, include: { roles: { include: { role: true } } } });
    if (!target?.isStaff) throw NotFound('staff');
    if (target.roles.some((r) => r.role.key === 'owner')) throw new AppError('staff.owner_locked', 'Le propriétaire ne peut pas être modifié', 403);
    const roles = await this.prisma.role.findMany({ where: { key: { in: b.roleKeys, not: 'owner' } } });
    await this.prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { userId: id } });
      await tx.userRole.createMany({ data: roles.map((r) => ({ userId: id, roleId: r.id })) });
      await tx.user.update({ where: { id }, data: { isStaff: roles.length > 0, ...(b.status ? { status: b.status } : {}) } });
      if (b.status === 'SUSPENDED' || roles.length === 0) await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit.log({ actorId: u.id, action: 'staff.update', entity: 'user', entityId: id, metadata: b }, tx);
    });
    return { ok: true };
  }

  // ── Journal d'activité ──
  @RequirePermissions('audit.read')
  @Get('audit')
  async auditLog(@ZQuery(adminListQuery) q: AdminListQuery, @Query('entity') entity?: string, @Query('actorId') actorId?: string) {
    const where: Prisma.AuditLogWhereInput = { ...(entity ? { entity } : {}), ...(actorId ? { actorId } : {}), ...(q.q ? { action: { contains: q.q } } : {}), ...(q.from || q.to ? { createdAt: { gte: q.from, lte: q.to } } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize, include: { actor: { select: { email: true } } } }),
      this.prisma.auditLog.count({ where }),
    ]);
    return paginate(rows, total, q.page, q.pageSize);
  }
}
