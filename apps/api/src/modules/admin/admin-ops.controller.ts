import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { PrismaService, Prisma } from '../../database';
import { CurrentUser, RequirePermissions, type AuthUser } from '../../common/request-context';
import { ApiZodBody, ZBody, ZQuery } from '../../common/zod';
import { AppError, NotFound } from '../../common/errors';
import { paginate } from '../../common/pagination';
import { AuditService } from '../audit/audit.service';
import { InventoryService } from '../inventory/inventory.service';
import { OrdersService } from '../orders/orders.service';
import { PaymentsService } from '../payments/payments.service';
import { ReturnsService } from '../returns/returns.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SOLD_STATUSES } from '../orders/order-status';
import { ImportsService } from './imports.service';
import {
  adminListQuery, customerStatusSchema, importUploadSchema, orderNoteSchema, orderTransitionSchema, refundSchema, returnTransitionSchema,
  shipmentEventSchema, shipmentSchema, sourceSchema, stockAdjustSchema, supplierSchema, thresholdSchema, type AdminListQuery,
} from './admin.schemas';

const SHIPMENT_TO_ORDER: Record<string, string> = { SHIPPED: 'SHIPPED', IN_TRANSIT: 'IN_TRANSIT', OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY', DELIVERED: 'DELIVERED' };

@ApiTags('admin · opérations')
@Controller('admin')
export class AdminOpsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly inventory: InventoryService,
    private readonly orders: OrdersService,
    private readonly payments: PaymentsService,
    private readonly returns: ReturnsService,
    private readonly imports: ImportsService,
    private readonly notifications: NotificationsService,
  ) {}

  // ───────────────────────────── Tableau de bord ─────────────────────────────

  /** Indicateurs calculés exclusivement à partir des commandes réellement payées. */
  @RequirePermissions('dashboard.read')
  @Get('dashboard')
  async dashboard(@Query('from') fromQ?: string, @Query('to') toQ?: string) {
    const to = toQ ? new Date(toQ) : new Date();
    const from = fromQ ? new Date(fromQ) : new Date(to.getTime() - 30 * 86_400_000);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) throw new AppError('dashboard.period_invalid', 'Période invalide', 422);
    const sold = { status: { in: SOLD_STATUSES }, paidAt: { gte: from, lte: to }, isDemo: false };

    const [byCurrency, unitsAgg, topLines, pendingPayment, toPrepare, views, lowStock, series, lowCount] = await Promise.all([
      this.prisma.order.groupBy({ by: ['currency'], where: sold, _sum: { total: true }, _count: { _all: true } }),
      this.prisma.orderLine.aggregate({ where: { order: sold }, _sum: { quantity: true } }),
      this.prisma.orderLine.groupBy({ by: ['productId', 'name'], where: { order: sold, productId: { not: null } }, _sum: { quantity: true, total: true }, orderBy: { _sum: { quantity: 'desc' } }, take: 10 }),
      this.prisma.order.count({ where: { status: 'PENDING_PAYMENT' } }),
      this.prisma.order.count({ where: { status: { in: ['PAID', 'PROCESSING'] } } }),
      this.prisma.productView.count({ where: { viewedAt: { gte: from, lte: to } } }),
      this.prisma.$queryRaw<{ variantId: string; sku: string; quantity: number; reserved: number; alertThreshold: number }[]>(Prisma.sql`
        SELECT i."variantId", v.sku, i.quantity, i.reserved, i."alertThreshold"
        FROM inventories i JOIN product_variants v ON v.id = i."variantId"
        WHERE v.status = 'PUBLISHED' AND i.quantity - i.reserved <= i."alertThreshold"
        ORDER BY i.quantity - i.reserved ASC LIMIT 20`),
      this.prisma.$queryRaw<{ day: Date; currency: string; revenue: bigint; orders: bigint }[]>(Prisma.sql`
        SELECT date_trunc('day', "paidAt") AS day, currency, SUM(total)::bigint AS revenue, COUNT(*)::bigint AS orders
        FROM orders WHERE status::text = ANY(${SOLD_STATUSES}::text[]) AND "isDemo" = false AND "paidAt" BETWEEN ${from} AND ${to}
        GROUP BY 1, 2 ORDER BY 1`),
      this.prisma.$queryRaw<{ c: bigint }[]>(Prisma.sql`SELECT COUNT(*)::bigint AS c FROM inventories i JOIN product_variants v ON v.id = i."variantId" WHERE v.status='PUBLISHED' AND i.quantity - i.reserved <= i."alertThreshold"`),
    ]);
    return {
      period: { from, to },
      revenue: byCurrency.map((r) => ({ currency: r.currency, amount: r._sum.total ?? 0, orders: r._count._all, averageOrder: r._count._all ? Math.round((r._sum.total ?? 0) / r._count._all) : 0 })),
      orders: byCurrency.reduce((s, r) => s + r._count._all, 0),
      unitsSold: unitsAgg._sum.quantity ?? 0,
      productViews: views,
      topProducts: topLines.map((t) => ({ productId: t.productId, name: t.name, quantity: t._sum.quantity ?? 0, revenue: t._sum.total ?? 0 })),
      pendingPayments: pendingPayment,
      ordersToPrepare: toPrepare,
      lowStock: { count: Number(lowCount[0]?.c ?? 0), items: lowStock },
      series: series.map((s) => ({ day: s.day, currency: s.currency, revenue: Number(s.revenue), orders: Number(s.orders) })),
    };
  }

  // ───────────────────────────────── Stocks ─────────────────────────────────

  @RequirePermissions('inventory.read')
  @Get('inventory')
  async inventoryList(@ZQuery(adminListQuery) q: AdminListQuery, @Query('low') low?: string) {
    const where: Prisma.ProductVariantWhereInput = {
      status: { not: 'ARCHIVED' },
      ...(q.q ? { OR: [{ sku: { contains: q.q, mode: 'insensitive' } }, { product: { translations: { some: { name: { contains: q.q, mode: 'insensitive' } } } } }] } : {}),
    };
    let ids: string[] | undefined;
    if (low === 'true') {
      ids = (await this.prisma.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT "variantId" AS id FROM inventories WHERE quantity - reserved <= "alertThreshold"`)).map((r) => r.id);
      where.id = { in: ids };
    }
    const [rows, total] = await Promise.all([
      this.prisma.productVariant.findMany({ where, skip: (q.page - 1) * q.pageSize, take: q.pageSize, orderBy: { sku: 'asc' }, include: { inventory: true, product: { select: { id: true, reference: true, fulfillmentMode: true, translations: { where: { locale: 'fr' }, select: { name: true } } } } } }),
      this.prisma.productVariant.count({ where }),
    ]);
    return paginate(rows, total, q.page, q.pageSize);
  }

  @RequirePermissions('inventory.read')
  @Get('inventory/:variantId/movements')
  movements(@Param('variantId', ParseUUIDPipe) variantId: string) {
    return this.prisma.stockMovement.findMany({ where: { variantId }, orderBy: { createdAt: 'desc' }, take: 200 });
  }

  @RequirePermissions('inventory.write')
  @Post('inventory/adjust')
  @ApiZodBody(stockAdjustSchema)
  async adjust(@ZBody(stockAdjustSchema) b: z.infer<typeof stockAdjustSchema>, @CurrentUser() u: AuthUser) {
    const inv = await this.inventory.adjust(b.variantId, b.delta, b.type, u.id, b.note, b.reference);
    await this.audit.log({ actorId: u.id, action: 'inventory.adjust', entity: 'variant', entityId: b.variantId, metadata: b });
    return inv;
  }

  @RequirePermissions('inventory.write')
  @Patch('inventory/:variantId/threshold')
  @ApiZodBody(thresholdSchema)
  threshold(@Param('variantId', ParseUUIDPipe) variantId: string, @ZBody(thresholdSchema) b: z.infer<typeof thresholdSchema>) {
    return this.prisma.inventory.upsert({ where: { variantId }, create: { variantId, alertThreshold: b.alertThreshold }, update: { alertThreshold: b.alertThreshold } });
  }

  // ───────────────────────────── Fournisseurs ─────────────────────────────

  @RequirePermissions('suppliers.write')
  @Get('suppliers')
  suppliers() {
    return this.prisma.supplier.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { sources: true } } } });
  }

  @RequirePermissions('suppliers.write')
  @Get('suppliers/:id')
  async supplier(@Param('id', ParseUUIDPipe) id: string) {
    const s = await this.prisma.supplier.findUnique({ where: { id }, include: { sources: { include: { product: { select: { reference: true, translations: { where: { locale: 'fr' }, select: { name: true } } } }, variant: { select: { sku: true } } } }, imports: { orderBy: { createdAt: 'desc' }, take: 20 } } });
    if (!s) throw NotFound('supplier');
    return s;
  }

  @RequirePermissions('suppliers.write')
  @Post('suppliers')
  @ApiZodBody(supplierSchema)
  async createSupplier(@ZBody(supplierSchema) b: z.infer<typeof supplierSchema>, @CurrentUser() u: AuthUser) {
    const s = await this.prisma.supplier.create({ data: b });
    await this.audit.log({ actorId: u.id, action: 'supplier.create', entity: 'supplier', entityId: s.id });
    return s;
  }

  @RequirePermissions('suppliers.write')
  @Put('suppliers/:id')
  @ApiZodBody(supplierSchema)
  async updateSupplier(@Param('id', ParseUUIDPipe) id: string, @ZBody(supplierSchema) b: z.infer<typeof supplierSchema>, @CurrentUser() u: AuthUser) {
    const s = await this.prisma.supplier.update({ where: { id }, data: b });
    await this.audit.log({ actorId: u.id, action: 'supplier.update', entity: 'supplier', entityId: id });
    return s;
  }

  @RequirePermissions('suppliers.write')
  @Post('sources')
  @ApiZodBody(sourceSchema)
  async createSource(@ZBody(sourceSchema) b: z.infer<typeof sourceSchema>, @CurrentUser() u: AuthUser) {
    const s = await this.prisma.$transaction(async (tx) => {
      if (b.isPrimary) await tx.productSource.updateMany({ where: { productId: b.productId, variantId: b.variantId ?? null }, data: { isPrimary: false } });
      return tx.productSource.create({ data: { ...b, lastSyncedAt: new Date() } });
    });
    await this.audit.log({ actorId: u.id, action: 'source.create', entity: 'product', entityId: b.productId, metadata: { supplierId: b.supplierId, cost: b.costAmount } });
    return s;
  }

  @RequirePermissions('suppliers.write')
  @Put('sources/:id')
  @ApiZodBody(sourceSchema)
  async updateSource(@Param('id', ParseUUIDPipe) id: string, @ZBody(sourceSchema) b: z.infer<typeof sourceSchema>, @CurrentUser() u: AuthUser) {
    const s = await this.prisma.$transaction(async (tx) => {
      // Index unique partiel « une source principale » : on retire l'ancienne avant de poser la nouvelle.
      if (b.isPrimary) await tx.productSource.updateMany({ where: { productId: b.productId, variantId: b.variantId ?? null, id: { not: id } }, data: { isPrimary: false } });
      return tx.productSource.update({ where: { id }, data: { ...b, lastSyncedAt: new Date() } });
    });
    await this.audit.log({ actorId: u.id, action: 'source.update', entity: 'product', entityId: b.productId, metadata: { sourceId: id, cost: b.costAmount, availability: b.sourceAvailability } });
    return s;
  }

  // ─────────────────────────────── Imports ───────────────────────────────

  @RequirePermissions('imports.write')
  @Get('imports')
  importList() {
    return this.imports.list();
  }

  @RequirePermissions('imports.write')
  @Get('imports/:id')
  importGet(@Param('id', ParseUUIDPipe) id: string, @Query('status') status?: string) {
    return this.imports.get(id, status);
  }

  @RequirePermissions('imports.write')
  @Post('imports')
  @ApiZodBody(importUploadSchema)
  importUpload(@ZBody(importUploadSchema) b: z.infer<typeof importUploadSchema>, @CurrentUser() u: AuthUser) {
    return this.imports.upload(b, u.id);
  }

  @RequirePermissions('imports.write')
  @Post('imports/:id/commit')
  importCommit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.imports.commit(id, u.id);
  }

  @RequirePermissions('imports.write')
  @HttpCode(204)
  @Post('imports/:id/cancel')
  importCancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.imports.cancel(id, u.id);
  }

  // ─────────────────────────────── Commandes ───────────────────────────────

  @RequirePermissions('orders.read')
  @Get('orders')
  async orderList(@ZQuery(adminListQuery) q: AdminListQuery) {
    const where: Prisma.OrderWhereInput = {
      ...(q.status ? { status: q.status as never } : {}),
      ...(q.from || q.to ? { createdAt: { gte: q.from, lte: q.to } } : {}),
      ...(q.q ? { OR: [{ orderNumber: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }, { lines: { some: { sku: { contains: q.q, mode: 'insensitive' } } } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.order.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize, select: { id: true, orderNumber: true, email: true, status: true, total: true, currency: true, createdAt: true, isDemo: true, _count: { select: { lines: true } }, payments: { select: { status: true, provider: true }, orderBy: { createdAt: 'desc' }, take: 1 } } }),
      this.prisma.order.count({ where }),
    ]);
    return paginate(rows, total, q.page, q.pageSize);
  }

  @RequirePermissions('orders.read')
  @Get('orders/:id')
  async order(@Param('id', ParseUUIDPipe) id: string) {
    const o = await this.prisma.order.findUnique({
      where: { id },
      include: { lines: true, history: { orderBy: { createdAt: 'asc' } }, notes: { orderBy: { createdAt: 'desc' } }, payments: { include: { refunds: true, events: { select: { type: true, receivedAt: true, error: true } } } }, shipments: { include: { events: { orderBy: { occurredAt: 'desc' } } } }, returns: { include: { lines: true } }, user: { select: { id: true, email: true, firstName: true, lastName: true } }, market: { select: { code: true, name: true } } },
    });
    if (!o) throw NotFound('order');
    const { guestTokenHash: _g, ...rest } = o;
    return rest;
  }

  @RequirePermissions('orders.write')
  @Post('orders/:id/transition')
  @ApiZodBody(orderTransitionSchema)
  async transition(@Param('id', ParseUUIDPipe) id: string, @ZBody(orderTransitionSchema) b: z.infer<typeof orderTransitionSchema>, @CurrentUser() u: AuthUser) {
    const o = await this.prisma.order.findUnique({ where: { id } });
    if (!o) throw NotFound('order');
    if (b.to === 'CANCELLED' && o.status !== 'PENDING_PAYMENT') {
      const paid = await this.prisma.payment.count({ where: { orderId: id, status: { in: ['SUCCEEDED', 'PARTIALLY_REFUNDED'] } } });
      if (paid) throw new AppError('order.refund_required', 'Commande payée : effectuez un remboursement plutôt qu’une annulation', 409);
    }
    await this.prisma.$transaction(async (tx) => {
      const ok = await this.orders.transition(tx, id, o.status, b.to, 'MANUAL', u.id, b.note);
      if (!ok) throw new AppError('order.concurrent', 'La commande a été modifiée entre-temps', 409);
      await this.audit.log({ actorId: u.id, action: 'order.transition', entity: 'order', entityId: id, metadata: { from: o.status, to: b.to, note: b.note } }, tx);
    });
    return this.order(id);
  }

  @RequirePermissions('orders.write')
  @Post('orders/:id/notes')
  @ApiZodBody(orderNoteSchema)
  note(@Param('id', ParseUUIDPipe) id: string, @ZBody(orderNoteSchema) b: z.infer<typeof orderNoteSchema>, @CurrentUser() u: AuthUser) {
    return this.prisma.orderNote.create({ data: { orderId: id, authorId: u.id, body: b.body } });
  }

  @RequirePermissions('orders.write')
  @Post('orders/:id/shipments')
  @ApiZodBody(shipmentSchema)
  async createShipment(@Param('id', ParseUUIDPipe) id: string, @ZBody(shipmentSchema) b: z.infer<typeof shipmentSchema>, @CurrentUser() u: AuthUser) {
    const o = await this.prisma.order.findUnique({ where: { id } });
    if (!o) throw NotFound('order');
    if (!['PAID', 'PROCESSING'].includes(o.status)) throw new AppError('shipment.order_not_ready', 'La commande doit être payée avant expédition', 409);
    const template = (o.shippingMethod as { trackingUrlTemplate?: string | null }).trackingUrlTemplate;
    const trackingUrl = b.trackingUrl ?? (template && b.trackingNumber ? template.replace('{tracking}', encodeURIComponent(b.trackingNumber)) : undefined);
    const s = await this.prisma.shipment.create({ data: { orderId: id, carrier: b.carrier, trackingNumber: b.trackingNumber, trackingUrl } });
    await this.audit.log({ actorId: u.id, action: 'shipment.create', entity: 'order', entityId: id, metadata: { shipmentId: s.id, carrier: b.carrier } });
    return s;
  }

  /** Événement de suivi saisi manuellement — identifié comme tel (source MANUAL). */
  @RequirePermissions('orders.write')
  @Post('shipments/:id/events')
  @ApiZodBody(shipmentEventSchema)
  async shipmentEvent(@Param('id', ParseUUIDPipe) id: string, @ZBody(shipmentEventSchema) b: z.infer<typeof shipmentEventSchema>, @CurrentUser() u: AuthUser) {
    const s = await this.prisma.shipment.findUnique({ where: { id }, include: { order: true } });
    if (!s) throw NotFound('shipment');
    await this.prisma.$transaction(async (tx) => {
      await tx.shipmentEvent.create({ data: { shipmentId: id, status: b.status, description: b.description, location: b.location, occurredAt: b.occurredAt, source: 'MANUAL', actorId: u.id } });
      await tx.shipment.update({ where: { id }, data: { status: b.status, ...(b.status === 'SHIPPED' ? { shippedAt: b.occurredAt } : {}), ...(b.status === 'DELIVERED' ? { deliveredAt: b.occurredAt } : {}) } });
      const target = SHIPMENT_TO_ORDER[b.status];
      const order = await tx.order.findUniqueOrThrow({ where: { id: s.orderId } });
      if (target && target !== order.status) {
        // Avance le statut de commande si la transition est permise (ex. PAID → SHIPPED).
        const path: string[] = order.status === 'PAID' && target !== 'SHIPPED' ? ['SHIPPED', target] : [target];
        let cur = order.status;
        for (const step of path) {
          const moved = await this.orders.transition(tx, order.id, cur, step as never, 'MANUAL', u.id, `Suivi manuel : ${b.status}`).catch(() => false);
          if (moved) cur = step as never;
        }
      }
      await this.audit.log({ actorId: u.id, action: 'shipment.event', entity: 'shipment', entityId: id, metadata: { status: b.status, source: 'MANUAL' } }, tx);
    });
    return this.prisma.shipment.findUnique({ where: { id }, include: { events: { orderBy: { occurredAt: 'desc' } } } });
  }

  @RequirePermissions('orders.refund')
  @Post('refunds')
  @ApiZodBody(refundSchema)
  refund(@ZBody(refundSchema) b: z.infer<typeof refundSchema>, @CurrentUser() u: AuthUser) {
    return this.payments.refund(b.paymentId, b.amount, b.reason, u.id);
  }

  // ──────────────────────────────── Retours ────────────────────────────────

  @RequirePermissions('returns.write')
  @Get('returns')
  returnList(@Query('status') status?: string) {
    return this.prisma.returnRequest.findMany({ where: status ? { status: status as never } : {}, orderBy: { createdAt: 'desc' }, take: 200, include: { order: { select: { orderNumber: true, email: true } }, lines: { include: { orderLine: { select: { name: true, sku: true, unitPrice: true } } } } } });
  }

  @RequirePermissions('returns.write')
  @Post('returns/:id/transition')
  @ApiZodBody(returnTransitionSchema)
  returnTransition(@Param('id', ParseUUIDPipe) id: string, @ZBody(returnTransitionSchema) b: z.infer<typeof returnTransitionSchema>, @CurrentUser() u: AuthUser) {
    return this.returns.transition(id, b.to, u.id, b.note);
  }

  // ──────────────────────────────── Clients ────────────────────────────────

  @RequirePermissions('customers.read')
  @Get('customers')
  async customers(@ZQuery(adminListQuery) q: AdminListQuery) {
    const where: Prisma.UserWhereInput = { isStaff: false, ...(q.q ? { OR: [{ email: { contains: q.q, mode: 'insensitive' } }, { lastName: { contains: q.q, mode: 'insensitive' } }] } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize, select: { id: true, email: true, firstName: true, lastName: true, status: true, createdAt: true, emailVerifiedAt: true, _count: { select: { orders: true } } } }),
      this.prisma.user.count({ where }),
    ]);
    return paginate(rows, total, q.page, q.pageSize);
  }

  @RequirePermissions('customers.read')
  @Get('customers/:id')
  async customer(@Param('id', ParseUUIDPipe) id: string) {
    const c = await this.prisma.user.findUnique({ where: { id }, select: { id: true, email: true, firstName: true, lastName: true, phone: true, countryCode: true, locale: true, status: true, createdAt: true, emailVerifiedAt: true, addresses: true, orders: { orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, orderNumber: true, status: true, total: true, currency: true, createdAt: true } }, reviews: { select: { id: true, rating: true, status: true, productId: true } } } });
    if (!c) throw NotFound('customer');
    return c;
  }

  @RequirePermissions('customers.write')
  @Patch('customers/:id/status')
  @ApiZodBody(customerStatusSchema)
  async customerStatus(@Param('id', ParseUUIDPipe) id: string, @ZBody(customerStatusSchema) b: z.infer<typeof customerStatusSchema>, @CurrentUser() u: AuthUser) {
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { status: b.status } });
      if (b.status === 'SUSPENDED') await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit.log({ actorId: u.id, action: 'customer.status', entity: 'user', entityId: id, metadata: b }, tx);
    });
    await this.notifications.notify(id, 'account', `account.status.${b.status}`, {});
    return { ok: true };
  }
}
