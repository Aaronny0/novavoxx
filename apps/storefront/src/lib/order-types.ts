import type { OrderStatus } from '@novavox/shared';

export interface OrderAddress { firstName: string; lastName: string; company?: string; countryCode: string; region?: string; city: string; postalCode?: string; street: string; streetNo?: string; line2?: string; phone: string }

export interface OrderDetail {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  email: string;
  locale: string;
  currency: string;
  subtotal: number;
  discountTotal: number;
  shippingTotal: number;
  taxTotal: number;
  total: number;
  pricesIncludeTax: boolean;
  createdAt: string;
  reservationExpiresAt: string | null;
  shippingAddress: OrderAddress;
  billingAddress: OrderAddress;
  shippingMethod: { name?: string | Record<string, string>; carrier?: string; minDays?: number; maxDays?: number } | null;
  promotionsSnapshot: Array<{ label: string; code?: string | null }>;
  lines: Array<{ id: string; productId: string | null; name: string; variantLabel: string | null; sku: string; imageUrl: string | null; unitPrice: number; unitDiscount: number; quantity: number; total: number; productSnapshot: { slug?: string } }>;
  history: Array<{ id: string; fromStatus: OrderStatus | null; toStatus: OrderStatus; createdAt: string }>;
  payments: Array<{ id: string; provider: string; amount: number; currency: string; status: string; createdAt: string; refundedAmount: number }>;
  shipments: Array<{ id: string; carrier: string; trackingNumber: string | null; trackingUrl: string | null; status: string; shippedAt: string | null; deliveredAt: string | null; events: Array<{ id: string; status: string; description: string | null; location: string | null; occurredAt: string }> }>;
  returns: Array<{ id: string; status: string; reason: string; createdAt: string }>;
}

export interface OrderSummary { id: string; orderNumber: string; status: OrderStatus; total: number; currency: string; createdAt: string; lines: Array<{ name: string; imageUrl: string | null; quantity: number }> }

export interface PaymentStatusView { orderStatus: OrderStatus; payment: { id: string; status: string; failureReason: string | null; provider: string } | null; reservationExpiresAt: string | null }

/** Jeton d'accès invité conservé dans l'onglet (jamais dans un cookie lisible par le serveur). */
export const guestTokenKey = (orderNumber: string) => `nv_order_token_${orderNumber}`;
export function readGuestToken(orderNumber: string): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return sessionStorage.getItem(guestTokenKey(orderNumber)) ?? localStorage.getItem(guestTokenKey(orderNumber)) ?? undefined;
}
export function saveGuestToken(orderNumber: string, token: string) {
  sessionStorage.setItem(guestTokenKey(orderNumber), token);
}
