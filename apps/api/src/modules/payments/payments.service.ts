import { Inject, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { formatMoney } from '@novavox/shared';
import { PrismaService, Prisma } from '../../database';
import { AppError, NotFound } from '../../common/errors';
import { env } from '../../config/env';
import { OrdersService } from '../orders/orders.service';
import { AuditService } from '../audit/audit.service';
import { PAYMENT_PROVIDERS, type PaymentProvider, type ProviderEvent } from './payment-provider';
import { TestPaymentProvider } from './test.provider';
import { BeneficiaryService } from './beneficiary.service';
import { AdminNotificationsService } from '../analytics/admin-notifications.service';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger('Payments');
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly audit: AuditService,
    private readonly beneficiary: BeneficiaryService,
    private readonly adminNotices: AdminNotificationsService,
    @Inject(PAYMENT_PROVIDERS) private readonly providers: Map<string, PaymentProvider>,
  ) {}

  provider(key: string): PaymentProvider {
    const p = this.providers.get(key);
    if (!p) throw new AppError('payment.provider_unavailable', 'Moyen de paiement indisponible', 422);
    return p;
  }

  available() {
    return [...this.providers.values()].map((p) => ({ provider: p.key, methods: p.methods, testMode: p.testMode }));
  }

  /** Initialise une tentative de paiement pour une commande en attente. */
  async initiate(orderId: string, providerKey: string) {
    const provider = this.provider(providerKey);
    const order = await this.prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    if (order.status !== 'PENDING_PAYMENT') throw new AppError('payment.order_not_payable', 'Cette commande n’est pas en attente de paiement', 409);
    if (order.reservationExpiresAt && order.reservationExpiresAt < new Date()) throw new AppError('payment.order_expired', 'Le délai de paiement a expiré', 409);
    // Une seule tentative active à la fois : les précédentes sont annulées.
    await this.prisma.payment.updateMany({ where: { orderId, status: { in: ['PENDING', 'REQUIRES_ACTION'] } }, data: { status: 'CANCELLED', failureReason: 'superseded' } });
    const payment = await this.prisma.payment.create({
      data: { orderId, provider: provider.key, amount: order.total, currency: order.currency, idempotencyKey: randomUUID(), status: 'PENDING' },
    });
    const beneficiary = (await this.beneficiary.current()) ?? undefined;
    const init = await provider.createPayment({
      paymentId: payment.id, orderNumber: order.orderNumber, amount: order.total, currency: order.currency,
      email: order.email, locale: order.locale, returnUrl: `${env().STOREFRONT_URL}/${order.locale}/payment-result?order=${order.orderNumber}`, beneficiary,
    });
    await this.prisma.payment.update({ where: { id: payment.id }, data: { providerReference: init.providerReference, redirectUrl: init.redirectUrl ?? null, status: 'REQUIRES_ACTION' } });
    return { paymentId: payment.id, redirectUrl: init.redirectUrl ?? null, testMode: provider.testMode };
  }

  /** Tentative active réutilisable (rejeu idempotent) ; sinon nouvelle tentative. */
  async activeOrInitiate(orderId: string, providerKey: string) {
    const active = await this.prisma.payment.findFirst({ where: { orderId, provider: providerKey, status: 'REQUIRES_ACTION' }, orderBy: { createdAt: 'desc' } });
    if (active) return { paymentId: active.id, redirectUrl: active.redirectUrl, testMode: this.provider(providerKey).testMode };
    return this.initiate(orderId, providerKey);
  }

  /**
   * Traitement idempotent d'un webhook : signature vérifiée par le prestataire, événement unique
   * (provider, eventId), montant ET devise comparés au paiement attendu, transition de commande gardée.
   */
  async handleWebhook(providerKey: string, rawBody: Buffer | undefined, headers: Record<string, string | string[] | undefined>) {
    const provider = this.provider(providerKey);
    if (!rawBody) throw new AppError('webhook.body_missing', 'Corps brut absent', 400);
    let event: ProviderEvent;
    try {
      event = provider.parseWebhook(rawBody, headers);
    } catch (e) {
      this.logger.warn({ msg: 'webhook rejected', provider: providerKey, err: (e as Error).message });
      throw e;
    }

    try {
      await this.prisma.paymentEvent.create({ data: { provider: providerKey, eventId: event.eventId, type: event.type, payload: event.raw as Prisma.InputJsonValue, signatureValid: true } });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') return { received: true, duplicate: true };
      throw e;
    }

    const payment = await this.prisma.payment.findUnique({ where: { provider_providerReference: { provider: providerKey, providerReference: event.providerReference } }, include: { order: true } });
    const finish = (error?: string) => this.prisma.paymentEvent.update({ where: { provider_eventId: { provider: providerKey, eventId: event.eventId } }, data: { processedAt: new Date(), error, paymentId: payment?.id } });
    if (!payment) {
      await finish('payment_not_found');
      return { received: true };
    }
    if (event.amount !== payment.amount || event.currency !== payment.currency) {
      await this.prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED', failureReason: 'amount_mismatch' } });
      await finish('amount_or_currency_mismatch');
      this.logger.error({ msg: 'payment amount mismatch', paymentId: payment.id, expected: [payment.amount, payment.currency], got: [event.amount, event.currency] });
      return { received: true };
    }

    let paidNow = false;
    await this.prisma.$transaction(async (tx) => {
      if (event.status === 'SUCCEEDED') {
        const r = await tx.payment.updateMany({ where: { id: payment.id, status: { in: ['PENDING', 'REQUIRES_ACTION', 'AUTHORIZED', 'FAILED'] } }, data: { status: 'SUCCEEDED', failureReason: null } });
        if (r.count === 1) {
          const moved = await this.orders.transition(tx, payment.orderId, 'PENDING_PAYMENT', 'PAID', 'PAYMENT', null, `Paiement ${payment.provider} confirmé`);
          paidNow = !!moved;
          if (!moved && payment.order.status === 'CANCELLED') {
            // Paiement reçu après expiration : à rembourser (signalé à l'administration).
            await this.audit.log({ action: 'payment.received_after_cancel', entity: 'payment', entityId: payment.id, metadata: { orderNumber: payment.order.orderNumber } }, tx);
          }
        }
      } else if (event.status === 'FAILED' || event.status === 'CANCELLED') {
        await tx.payment.updateMany({ where: { id: payment.id, status: { in: ['PENDING', 'REQUIRES_ACTION', 'AUTHORIZED'] } }, data: { status: event.status, failureReason: event.failureReason ?? event.status.toLowerCase() } });
      }
    });
    await finish();
    if (paidNow) {
      await this.adminNotices.notify({
        type: 'payment_received',
        title: `Nouveau paiement : ${formatMoney({ amount: payment.amount, currency: payment.currency }, 'es-ES')}`,
        body: `Commande ${payment.order.orderNumber} payée (${payment.provider}) par ${payment.order.email}`,
        link: `/admin/orders/${payment.orderId}`,
        data: { orderNumber: payment.order.orderNumber, amount: payment.amount, currency: payment.currency },
      });
    }
    return { received: true };
  }

  /** Statut consultable par la page de résultat — n'est qu'un reflet de l'état serveur. */
  async statusForOrder(orderId: string) {
    const p = await this.prisma.payment.findFirst({ where: { orderId }, orderBy: { createdAt: 'desc' }, select: { id: true, status: true, failureReason: true, provider: true } });
    return p;
  }

  async refund(paymentId: string, amount: number, reason: string | undefined, actorId: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId }, include: { order: true } });
    if (!payment) throw NotFound('payment');
    if (!['SUCCEEDED', 'PARTIALLY_REFUNDED'].includes(payment.status)) throw new AppError('refund.not_allowed', 'Paiement non remboursable', 409);
    if (amount <= 0 || amount > payment.amount - payment.refundedAmount) throw new AppError('refund.amount_invalid', 'Montant de remboursement invalide', 422);
    const result = await this.provider(payment.provider).refund(payment.providerReference ?? '', amount, payment.currency);
    return this.prisma.$transaction(async (tx) => {
      const refund = await tx.refund.create({ data: { paymentId, amount, reason, status: result.status === 'SUCCEEDED' ? 'SUCCEEDED' : result.status === 'FAILED' ? 'FAILED' : 'PENDING', providerReference: result.providerReference, actorId } });
      if (result.status === 'FAILED') return refund;
      const refunded = payment.refundedAmount + amount;
      const full = refunded >= payment.amount;
      const r = await tx.payment.updateMany({ where: { id: paymentId, refundedAmount: payment.refundedAmount }, data: { refundedAmount: refunded, status: full ? 'REFUNDED' : 'PARTIALLY_REFUNDED' } });
      if (r.count !== 1) throw new AppError('refund.concurrent', 'Remboursement concurrent détecté, réessayez', 409);
      if (full && payment.order.status !== 'REFUNDED' && payment.order.status !== 'CANCELLED' && payment.order.status !== 'PENDING_PAYMENT') {
        await this.orders.transition(tx, payment.orderId, payment.order.status, 'REFUNDED', 'MANUAL', actorId, reason);
      }
      await this.audit.log({ actorId, action: 'payment.refund', entity: 'payment', entityId: paymentId, metadata: { amount, currency: payment.currency, full, reason } }, tx);
      return refund;
    });
  }

  /** Simulation du prestataire de test : construit et signe un webhook puis le traite. */
  async simulateTest(reference: string, outcome: 'SUCCEEDED' | 'FAILED' | 'CANCELLED') {
    const provider = this.providers.get('test');
    if (!(provider instanceof TestPaymentProvider)) throw new AppError('payment.test_disabled', 'Le paiement de test est désactivé', 404);
    const payment = await this.prisma.payment.findUnique({ where: { provider_providerReference: { provider: 'test', providerReference: reference } }, include: { order: { select: { orderNumber: true, locale: true } } } });
    if (!payment) throw NotFound('payment');
    const body = JSON.stringify({ id: `evt_${randomUUID()}`, type: `payment.${outcome.toLowerCase()}`, data: { reference, status: outcome, amount: payment.amount, currency: payment.currency, reason: outcome === 'FAILED' ? 'card_declined_test' : undefined } });
    await this.handleWebhook('test', Buffer.from(body), { 'x-novavox-signature': provider.sign(body) });
    return { orderNumber: payment.order.orderNumber, locale: payment.order.locale };
  }

  async testPaymentInfo(reference: string) {
    const p = await this.prisma.payment.findUnique({ where: { provider_providerReference: { provider: 'test', providerReference: reference } }, select: { amount: true, currency: true, status: true, order: { select: { orderNumber: true } } } });
    if (!p) throw NotFound('payment');
    return { amount: p.amount, currency: p.currency, status: p.status, orderNumber: p.order.orderNumber };
  }
}
