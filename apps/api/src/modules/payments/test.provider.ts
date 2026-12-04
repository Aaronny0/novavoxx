import { randomUUID } from 'node:crypto';
import { hmacSha256, safeEqual } from '../../common/crypto';
import { AppError } from '../../common/errors';
import type { PaymentProvider, ProviderEvent, ProviderPaymentInit, ProviderPaymentRequest } from './payment-provider';

const TOLERANCE_SECONDS = 300;

/**
 * Prestataire de TEST (développement / préproduction uniquement — refusé en production par la config).
 * Il redirige vers une page NOVAVOX clairement étiquetée « mode test » où l'on choisit le résultat ;
 * le résultat est ensuite transmis par un webhook signé HMAC, exactement comme un vrai prestataire.
 */
export class TestPaymentProvider implements PaymentProvider {
  readonly key = 'test';
  readonly methods = ['card'];
  readonly testMode = true;

  constructor(private readonly secret: string, private readonly storefrontUrl: string) {}

  async createPayment(req: ProviderPaymentRequest): Promise<ProviderPaymentInit> {
    const providerReference = `test_${randomUUID()}`;
    const url = new URL(`/${req.locale}/test-payment`, this.storefrontUrl);
    url.searchParams.set('ref', providerReference);
    url.searchParams.set('order', req.orderNumber);
    return { providerReference, redirectUrl: url.toString() };
  }

  sign(rawBody: string, timestamp = Math.floor(Date.now() / 1000)) {
    return `t=${timestamp},v1=${hmacSha256(this.secret, `${timestamp}.${rawBody}`)}`;
  }

  parseWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): ProviderEvent {
    const header = String(headers['x-novavox-signature'] ?? '');
    const parts = Object.fromEntries(header.split(',').map((kv) => kv.split('=') as [string, string]));
    const t = Number(parts['t']);
    const v1 = parts['v1'] ?? '';
    if (!t || !v1) throw new AppError('webhook.signature_missing', 'Signature absente', 400);
    if (Math.abs(Date.now() / 1000 - t) > TOLERANCE_SECONDS) throw new AppError('webhook.timestamp', 'Horodatage hors tolérance (rejeu ?)', 400);
    const expected = hmacSha256(this.secret, `${t}.${rawBody.toString('utf8')}`);
    if (!safeEqual(expected, v1)) throw new AppError('webhook.signature_invalid', 'Signature invalide', 400);
    const body = JSON.parse(rawBody.toString('utf8')) as { id: string; type: string; data: { reference: string; status: ProviderEvent['status']; amount: number; currency: string; reason?: string } };
    return { eventId: body.id, type: body.type, providerReference: body.data.reference, status: body.data.status, amount: body.data.amount, currency: body.data.currency, failureReason: body.data.reason, raw: body };
  }

  async refund(_ref: string, _amount: number, _currency: string) {
    return { providerReference: `test_refund_${randomUUID()}`, status: 'SUCCEEDED' as const };
  }
}
