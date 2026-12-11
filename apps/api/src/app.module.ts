import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './database';
import { env } from './config/env';
import { GlobalExceptionFilter } from './common/errors';
import { OriginGuardMiddleware } from './common/origin.middleware';
import { AuditModule } from './modules/audit/audit.service';
import { MailModule } from './modules/mail/mail.service';
import { NotificationsModule } from './modules/notifications/notifications.service';
import { AuthGuard } from './modules/auth/auth.guard';
import { AuthService } from './modules/auth/auth.service';
import { AdminAccessService } from './modules/auth/admin-access.service';
import { AuthController } from './modules/auth/auth.controller';
import { MarketsService } from './modules/markets/markets.service';
import { CategoryTreeService } from './modules/categories/category-tree.service';
import { PricingService } from './modules/pricing/pricing.service';
import { SEARCH_ENGINE } from './modules/search/search.engine';
import { PostgresSearchEngine } from './modules/search/postgres-search.engine';
import { SearchService } from './modules/search/search.service';
import { ProductsService } from './modules/catalog/products.service';
import { CatalogController } from './modules/catalog/catalog.controller';
import { ContentService } from './modules/content/content.service';
import { ContentController } from './modules/content/content.controller';
import { InventoryService } from './modules/inventory/inventory.service';
import { ShippingService } from './modules/shipping/shipping.service';
import { CartService } from './modules/cart/cart.service';
import { CartController } from './modules/cart/cart.controller';
import { OrdersService } from './modules/orders/orders.service';
import { OrdersController } from './modules/orders/orders.controller';
import { PAYMENT_PROVIDERS, type PaymentProvider } from './modules/payments/payment-provider';
import { TestPaymentProvider } from './modules/payments/test.provider';
import { PaymentsService } from './modules/payments/payments.service';
import { PaymentsController } from './modules/payments/payments.controller';
import { CheckoutService } from './modules/checkout/checkout.service';
import { CheckoutController } from './modules/checkout/checkout.controller';
import { WishlistService } from './modules/wishlist/wishlist.service';
import { WishlistController } from './modules/wishlist/wishlist.controller';
import { ReviewsService } from './modules/reviews/reviews.service';
import { ReviewsController } from './modules/reviews/reviews.controller';
import { ReturnsService } from './modules/returns/returns.service';
import { UsersController } from './modules/users/users.controller';
import { AdminProductsService } from './modules/admin/admin-products.service';
import { ImportsService } from './modules/admin/imports.service';
import { AdminCatalogController } from './modules/admin/admin-catalog.controller';
import { AdminOpsController } from './modules/admin/admin-ops.controller';
import { AdminContentController } from './modules/admin/admin-content.controller';
import { AdminSettingsController } from './modules/admin/admin-settings.controller';
import { AdminNotificationsModule } from './modules/analytics/admin-notifications.service';
import { AnalyticsService } from './modules/analytics/analytics.service';
import { AdminAnalyticsController, TrackController } from './modules/analytics/analytics.controller';
import { BeneficiaryService } from './modules/payments/beneficiary.service';
import { BeneficiaryController } from './modules/payments/beneficiary.controller';
import { HealthController } from './health.controller';

function paymentProviders(): Map<string, PaymentProvider> {
  const map = new Map<string, PaymentProvider>();
  for (const key of env().PAYMENT_PROVIDERS.split(',').map((s) => s.trim()).filter(Boolean)) {
    if (key === 'test') map.set('test', new TestPaymentProvider(env().PAYMENT_TEST_WEBHOOK_SECRET, env().STOREFRONT_URL));
    // Ajouter ici les prestataires réels une fois les contrats conclus (voir docs/PAYMENTS.md).
  }
  return map;
}

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    MailModule,
    NotificationsModule,
    AdminNotificationsModule,
    JwtModule.register({}),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: env().NODE_ENV === 'test' ? 10_000 : 300 }]),
  ],
  controllers: [
    HealthController, AuthController, CatalogController, ContentController, CartController, CheckoutController, OrdersController,
    PaymentsController, WishlistController, ReviewsController, UsersController,
    AdminCatalogController, AdminOpsController, AdminContentController, AdminSettingsController,
    TrackController, AdminAnalyticsController, BeneficiaryController,
  ],
  providers: [
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: PAYMENT_PROVIDERS, useFactory: paymentProviders },
    PostgresSearchEngine,
    { provide: SEARCH_ENGINE, useExisting: PostgresSearchEngine },
    AuthService, AdminAccessService, MarketsService, CategoryTreeService, PricingService, SearchService, ProductsService, ContentService,
    InventoryService, ShippingService, CartService, OrdersService, PaymentsService, CheckoutService, WishlistService,
    ReviewsService, ReturnsService, AdminProductsService, ImportsService, AnalyticsService, BeneficiaryService,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(OriginGuardMiddleware).forRoutes('*path');
  }
}
