import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Locale, OrderStatus } from '@novavox/shared';
import { PrismaService, type Tx } from '../../database';
import { AppError, Forbidden, NotFound } from '../../common/errors';
import { sha256, safeEqual } from '../../common/crypto';
import { paginate } from '../../common/pagination';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MailService } from '../mail/mail.service';
import { canTransition } from './order-status';

type Source = 'SYSTEM' | 'PAYMENT' | 'CARRIER' | 'MANUAL' | 'CUSTOMER';

@Injectable()
export class OrdersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Orders');
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly notifications: NotificationsService,
    private readonly mail: MailService,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.expireReservations().catch((e) => this.logger.error(e)), 60_000);
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /**
   * Transition atomique : l'UPDATE conditionnel sur le statut courant garantit qu'une même
   * transition (ex. confirmation de paiement) n'est appliquée qu'une seule fois.
   */
  async transition(tx: Tx, orderId: string, from: OrderStatus, to: OrderStatus, source: Source, actorId?: string | null, note?: string) {
    if (!canTransition(from, to)) throw new AppError('order.invalid_transition', `Transition ${from} → ${to} interdite`, 409);
    const extra = to === 'PAID' ? { paidAt: new Date() } : to === 'CANCELLED' ? { cancelledAt: new Date() } : {};
    const r = await tx.order.updateMany({ where: { id: orderId, status: from }, data: { status: to, ...extra } });
    if (r.count !== 1) return false;
    await tx.orderStatusHistory.create({ data: { orderId, fromStatus: from, toStatus: to, source, actorId: actorId ?? null, note } });
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { lines: true } });

    // Effets de bord stock / ventes, exécutés exactement une fois grâce à la garde ci-dessus.
    if (from === 'PENDING_PAYMENT' && to === 'PAID') {
      for (const l of order.lines) {
        if (l.variantId) await this.inventory.commitSale(tx, l.variantId, l.quantity, order.orderNumber);
        if (l.productId) await tx.product.update({ where: { id: l.productId }, data: { salesCount: { increment: l.quantity } } });
      }
      await tx.order.update({ where: { id: orderId }, data: { reservationExpiresAt: null } });
    }
    if (from === 'PENDING_PAYMENT' && to === 'CANCELLED') {
      for (const l of order.lines) if (l.variantId) await this.inventory.release(tx, l.variantId, l.quantity, order.orderNumber);
      await tx.promotion.updateMany({ where: { redemptions: { some: { orderId } } }, data: { usageCount: { decrement: 1 } } });
      await tx.promotionRedemption.deleteMany({ where: { orderId } });
    }
    if ((to === 'CANCELLED' || to === 'REFUNDED') && from !== 'PENDING_PAYMENT') {
      for (const l of order.lines) {
        if (l.productId) await tx.product.update({ where: { id: l.productId }, data: { salesCount: { decrement: l.quantity } } });
        // Remise en stock uniquement si la marchandise n'a pas quitté l'entrepôt.
        if (l.variantId && (from === 'PAID' || from === 'PROCESSING')) await this.inventory.restock(tx, l.variantId, l.quantity, order.orderNumber, actorId ?? undefined, `Annulation ${to}`);
      }
    }

    await this.notifications.notify(order.userId, 'order_status', `order.status.${to}`, { orderNumber: order.orderNumber }, `/account/orders/${order.orderNumber}`, tx);
    const locale = (order.locale === 'es' ? 'es' : 'fr') as Locale;
    await this.mail.send(order.email, to === 'PAID' ? 'order_confirmation' : 'order_status', locale, { orderNumber: order.orderNumber, status: to });
    return true;
  }

  /** Annule les commandes non payées dont la réservation de stock a expiré. */
  async expireReservations() {
    const expired = await this.prisma.order.findMany({ where: { status: 'PENDING_PAYMENT', reservationExpiresAt: { lt: new Date() } }, select: { id: true }, take: 100 });
    for (const o of expired) {
      await this.prisma.$transaction(async (tx) => {
        await tx.payment.updateMany({ where: { orderId: o.id, status: { in: ['PENDING', 'REQUIRES_ACTION'] } }, data: { status: 'CANCELLED', failureReason: 'reservation_expired' } });
        await this.transition(tx, o.id, 'PENDING_PAYMENT', 'CANCELLED', 'SYSTEM', null, 'Délai de paiement expiré');
      });
    }
    if (expired.length) this.logger.log({ msg: 'reservations expired', count: expired.length });
  }

  private detailInclude() {
    return {
      lines: true,
      history: { orderBy: { createdAt: 'asc' as const } },
      payments: { select: { id: true, provider: true, method: true, amount: true, currency: true, status: true, createdAt: true, refundedAmount: true } },
      shipments: { include: { events: { orderBy: { occurredAt: 'desc' as const } } } },
      returns: { include: { lines: true } },
    };
  }

  async listForUser(userId: string, page: number, pageSize: number) {
    const where = { userId };
    const [items, total] = await Promise.all([
      this.prisma.order.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize,
        select: { id: true, orderNumber: true, status: true, total: true, currency: true, createdAt: true, lines: { select: { name: true, imageUrl: true, quantity: true }, take: 4 } },
      }),
      this.prisma.order.count({ where }),
    ]);
    return paginate(items, total, page, pageSize);
  }

  /** Accès autorisé uniquement au propriétaire, ou à l'invité muni du jeton remis à la commande. */
  async getAuthorized(orderNumber: string, userId?: string, guestToken?: string) {
    const order = await this.prisma.order.findUnique({ where: { orderNumber }, include: this.detailInclude() });
    if (!order) throw NotFound('order');
    const ownerOk = !!userId && order.userId === userId;
    const guestOk = !!guestToken && !!order.guestTokenHash && safeEqual(sha256(guestToken), order.guestTokenHash);
    if (!ownerOk && !guestOk) throw NotFound('order');
    const { guestTokenHash: _g, idempotencyKey: _i, ...safe } = order;
    return safe;
  }

  async cancelByCustomer(orderNumber: string, userId: string) {
    const order = await this.prisma.order.findUnique({ where: { orderNumber } });
    if (!order || order.userId !== userId) throw NotFound('order');
    if (order.status !== 'PENDING_PAYMENT') throw Forbidden('order.cancel_not_allowed');
    await this.prisma.$transaction(async (tx) => {
      await tx.payment.updateMany({ where: { orderId: order.id, status: { in: ['PENDING', 'REQUIRES_ACTION'] } }, data: { status: 'CANCELLED' } });
      await this.transition(tx, order.id, 'PENDING_PAYMENT', 'CANCELLED', 'CUSTOMER', userId, 'Annulée par le client');
    });
  }
}
