/** Contrats de réponse de l'API v1 consommés par la boutique. */
import type { Money } from './money';

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ApiErrorBody {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
}

export type OrderStatus =
  | 'PENDING_PAYMENT' | 'PAID' | 'PROCESSING' | 'SHIPPED' | 'IN_TRANSIT'
  | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELLED' | 'REFUNDED';

export interface PriceView {
  /** Prix effectif après promotions automatiques, dans la devise d'affichage du marché. */
  current: Money;
  /** Prix de base avant promotion — présent uniquement si une promotion réelle s'applique. */
  original?: Money;
  /** Remise réelle en pourcentage entier (calculée côté serveur). */
  discountPercent?: number;
  promotionLabel?: string;
  promotionEndsAt?: string;
  /** Vrai si la devise affichée diffère de la devise réellement débitée. */
  isConverted: boolean;
  chargeCurrency: string;
  taxIncluded: boolean;
}

export type Availability = 'in_stock' | 'low_stock' | 'out_of_stock' | 'made_to_order';

export interface ProductCardView {
  id: string;
  slug: string;
  name: string;
  brand?: { name: string; slug: string };
  image?: { url: string; alt: string };
  secondaryImage?: { url: string; alt: string };
  price: PriceView;
  rating: { average: number; count: number };
  availability: Availability;
  defaultVariantId?: string;
  variantCount: number;
  isDemo: boolean;
}

export interface CategoryNode {
  id: string;
  code: string;
  slug: string;
  name: string;
  description?: string;
  imageUrl?: string;
  icon?: string;
  children: CategoryNode[];
}

export interface BreadcrumbItem { name: string; slug?: string; type: 'category' | 'product' | 'home' }

export interface AttributeView {
  code: string;
  name: string;
  dataType: string;
  unit?: string;
  value: string;
  raw: string | number | boolean | null;
}

export interface VariantView {
  id: string;
  sku: string;
  price: PriceView;
  availability: Availability;
  availableQuantity: number;
  axes: Record<string, { value: string; label: string }>;
  imageIds: string[];
}

export interface ProductDetailView {
  id: string;
  reference: string;
  slug: string;
  slugs: Record<string, string>;
  name: string;
  shortDescription?: string;
  description?: string;
  seoTitle?: string;
  seoDescription?: string;
  brand?: { name: string; slug: string };
  category: { id: string; slug: string; name: string };
  breadcrumb: BreadcrumbItem[];
  images: Array<{ id: string; url: string; alt: string; kind: string; variantId?: string }>;
  variants: VariantView[];
  variantAxes: Array<{ code: string; name: string; options: Array<{ value: string; label: string; swatch?: string }> }>;
  attributes: AttributeView[];
  rating: { average: number; count: number; distribution: Record<number, number> };
  delivery?: { minDays: number; maxDays: number; fromPrice: Money; freeOver?: Money } | null;
  isDemo: boolean;
  missingTranslation: boolean;
}

export interface FacetView {
  code: string;
  name: string;
  type: 'options' | 'range' | 'boolean';
  unit?: string;
  options?: Array<{ value: string; label: string; count: number; swatch?: string }>;
  min?: number;
  max?: number;
}

export interface ProductListView extends Paginated<ProductCardView> {
  facets: FacetView[];
}

export interface CartLineView {
  variantId: string;
  productId: string;
  slug: string;
  name: string;
  variantLabel?: string;
  sku: string;
  image?: { url: string; alt: string };
  quantity: number;
  unitPrice: Money;
  originalUnitPrice?: Money;
  lineTotal: Money;
  availableQuantity: number;
  issue?: 'out_of_stock' | 'insufficient_stock' | 'unavailable';
}

export interface CartView {
  id: string;
  currency: string;
  lines: CartLineView[];
  itemCount: number;
  subtotal: Money;
  discount: Money;
  shippingEstimate?: Money | null;
  tax: Money;
  taxIncluded: boolean;
  total: Money;
  promotionCode?: string;
  appliedPromotions: Array<{ label: string; amount: Money }>;
  promotionError?: string;
  hasIssues: boolean;
}

export interface ShippingOptionView {
  id: string;
  name: string;
  carrier: string;
  price: Money;
  minDays: number;
  maxDays: number;
  isFree: boolean;
}

export interface MarketView {
  code: string;
  name: string;
  countryCodes: string[];
  displayCurrency: string;
  transactionCurrency: string;
  locales: string[];
  defaultLocale: string;
  isDefault: boolean;
}

export interface SessionUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  locale: string;
  emailVerified: boolean;
  isStaff: boolean;
  permissions: string[];
}
