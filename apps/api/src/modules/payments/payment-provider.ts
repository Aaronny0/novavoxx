/**
 * Contrat d'un prestataire de paiement. L'architecture est indépendante des prestataires :
 * ajouter Stripe, un agrégateur Mobile Money, etc. = implémenter cette interface et l'enregistrer
 * dans PAYMENT_PROVIDERS. Aucune confirmation ne provient jamais d'une redirection navigateur :
 * seul un événement serveur vérifié (webhook signé) fait passer un paiement à SUCCEEDED.
 */
export interface ProviderPaymentRequest {
  paymentId: string;
  orderNumber: string;
  amount: number;
  currency: string;
  email: string;
  locale: string;
  returnUrl: string;
  /** Compte qui doit recevoir les fonds (configuré en administration). Jamais exposé au client. */
  beneficiary?: { holderName: string; iban: string; bic?: string };
}

export interface ProviderPaymentInit {
  providerReference: string;
  /** URL vers laquelle rediriger le client (page du prestataire). */
  redirectUrl?: string;
}

export type ProviderEventStatus = 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'REQUIRES_ACTION' | 'REFUNDED';

export interface ProviderEvent {
  eventId: string;
  type: string;
  providerReference: string;
  status: ProviderEventStatus;
  amount: number;
  currency: string;
  failureReason?: string;
  raw: unknown;
}

export interface PaymentProvider {
  readonly key: string;
  readonly methods: string[];
  readonly testMode: boolean;
  createPayment(req: ProviderPaymentRequest): Promise<ProviderPaymentInit>;
  /** Vérifie la signature et l'horodatage ; lève une erreur si invalide. */
  parseWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): ProviderEvent;
  refund(providerReference: string, amount: number, currency: string): Promise<{ providerReference: string; status: 'SUCCEEDED' | 'PENDING' | 'FAILED' }>;
}

export const PAYMENT_PROVIDERS = Symbol('PAYMENT_PROVIDERS');
