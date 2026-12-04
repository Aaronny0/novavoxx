import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database';
import { AppError, NotFound } from '../../common/errors';
import { NotificationsService } from '../notifications/notifications.service';
import { InventoryService } from '../inventory/inventory.service';
import { AuditService } from '../audit/audit.service';

export const RETURN_TRANSITIONS: Record<string, string[]> = {
  REQUESTED: ['APPROVED', 'REJECTED'],
  APPROVED: ['RECEIVED', 'CLOSED'],
  RECEIVED: ['INSPECTED'],
  INSPECTED: ['REFUNDED', 'REPLACED', 'REJECTED'],
  REFUNDED: ['CLOSED'],
  REPLACED: ['CLOSED'],
  REJECTED: ['CLOSED'],
  CLOSED: [],
};

@Injectable()
export class ReturnsService {
  constructor(private readonly prisma: PrismaService, private readonly notifications: NotificationsService, private readonly inventory: InventoryService, private readonly audit: AuditService) {}

  async policy() {
    const s = await this.prisma.setting.findUnique({ where: { key: 'returns.policy' } });
    return (s?.value as { days: number; excludedCategories?: string[] } | null) ?? null;
  }

  async request(userId: string, orderNumber: string, reason: string, lines: { orderLineId: string; quantity: number }[]) {
    const policy = await this.policy();
    if (!policy) throw new AppError('returns.not_configured', 'Aucune politique de retour n’est configurée', 422);
    const order = await this.prisma.order.findUnique({ where: { orderNumber }, include: { lines: { include: { returnLines: { include: { returnReq: true } } } }, history: true } });
    if (!order || order.userId !== userId) throw NotFound('order');
    if (order.status !== 'DELIVERED') throw new AppError('returns.not_delivered', 'Un retour n’est possible qu’après livraison', 422);
    const deliveredAt = order.history.filter((h) => h.toStatus === 'DELIVERED').at(-1)?.createdAt ?? order.updatedAt;
    if (Date.now() - deliveredAt.getTime() > policy.days * 86_400_000) throw new AppError('returns.window_closed', `Le délai de retour de ${policy.days} jours est dépassé`, 422);
    for (const l of lines) {
      const ol = order.lines.find((x) => x.id === l.orderLineId);
      if (!ol) throw new AppError('returns.line_invalid', 'Ligne de commande invalide', 422);
      const already = ol.returnLines.filter((r) => r.returnReq.status !== 'REJECTED').reduce((s, r) => s + r.quantity, 0);
      if (l.quantity > ol.quantity - already) throw new AppError('returns.quantity_invalid', 'Quantité de retour supérieure à la quantité retournable', 422);
    }
    return this.prisma.returnRequest.create({ data: { orderId: order.id, userId, reason, lines: { create: lines } }, include: { lines: true } });
  }

  mine(userId: string) {
    return this.prisma.returnRequest.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, include: { lines: { include: { orderLine: { select: { name: true, variantLabel: true } } } }, order: { select: { orderNumber: true } } } });
  }

  async transition(id: string, to: string, actorId: string, note?: string) {
    const r = await this.prisma.returnRequest.findUnique({ where: { id }, include: { lines: { include: { orderLine: true } } } });
    if (!r) throw NotFound('return');
    if (!RETURN_TRANSITIONS[r.status]?.includes(to)) throw new AppError('returns.invalid_transition', `Transition ${r.status} → ${to} interdite`, 409);
    return this.prisma.$transaction(async (tx) => {
      const u = await tx.returnRequest.updateMany({ where: { id, status: r.status }, data: { status: to as never, adminNote: note ?? r.adminNote } });
      if (u.count !== 1) throw new AppError('returns.concurrent', 'Retour modifié entre-temps', 409);
      // Remise en stock après contrôle de la marchandise.
      if (to === 'REFUNDED' || to === 'REPLACED') {
        for (const l of r.lines) if (l.orderLine.variantId && l.condition !== 'damaged') await this.inventory.restock(tx, l.orderLine.variantId, l.quantity, `RET-${id.slice(0, 8)}`, actorId, 'Retour client');
      }
      await this.notifications.notify(r.userId, 'return_status', `return.status.${to}`, { id }, '/account/returns', tx);
      await this.audit.log({ actorId, action: 'return.transition', entity: 'return', entityId: id, metadata: { from: r.status, to, note } }, tx);
    });
  }
}
