# Matrice des routes API ⇄ frontend

Générée par `scripts/routes-matrix.mjs` le 2026-12-11 (analyse statique). Préfixe global : `/api/v1`.

- Routes API détectées : **186**
- Routes sans consommateur frontend détecté : **23** (peuvent être légitimes : webhooks, santé, appelées par e-mail/scripts…)
- Appels frontend sans route API correspondante : **26**

| Méthode | Route | Handler | Accès | Permission | Entrée (schéma Zod) | Consommateur frontend | État |
|---|---|---|---|---|---|---|---|
| GET | `/account/addresses` | `users.addresses` | connecté |  | addressSchema | components/account/account-sections.tsx, components/account/account-shell.tsx, components/checkout/checkout-form.tsx (+1) | consommée |
| POST | `/account/addresses` | `users.addAddress` | connecté |  | addressSchema | components/account/account-sections.tsx, components/account/account-shell.tsx, components/checkout/checkout-form.tsx (+1) | consommée |
| DELETE | `/account/addresses/:id` | `users.deleteAddress` | connecté |  |  | components/account/account-sections.tsx | consommée |
| PUT | `/account/addresses/:id` | `users.updateAddress` | connecté |  | addressSchema | components/account/account-sections.tsx | consommée |
| GET | `/account/dashboard` | `users.dashboard` | connecté |  |  | components/account/dashboard.tsx | consommée |
| DELETE | `/account/history` | `users.clearHistory` | connecté |  | paginationSchema | components/account/account-sections.tsx, components/account/account-shell.tsx, i18n/routing.ts | consommée |
| GET | `/account/history` | `users.history` | connecté |  |  | components/account/account-sections.tsx, components/account/account-shell.tsx, i18n/routing.ts | consommée |
| POST | `/account/history/:productId` | `users.recordView` | connecté |  |  | components/product/purchase-panel.tsx | consommée |
| GET | `/account/notifications` | `users.notifications` | connecté |  | paginationSchema | components/account/account-sections.tsx, components/account/account-shell.tsx, i18n/routing.ts | consommée |
| PATCH | `/account/notifications/read` | `users.readAll` | connecté |  | returnSchema | components/account/account-sections.tsx | consommée |
| GET | `/account/profile` | `users.profile` | connecté |  | profileSchema | components/account/account-sections.tsx, components/account/account-shell.tsx, i18n/routing.ts | consommée |
| PUT | `/account/profile` | `users.updateProfile` | connecté |  | profileSchema | components/account/account-sections.tsx, components/account/account-shell.tsx, i18n/routing.ts | consommée |
| GET | `/account/returns` | `users.myReturns` | connecté |  | returnSchema | components/account/account-sections.tsx, components/account/account-shell.tsx, components/layout/footer.tsx (+1) | consommée |
| POST | `/account/returns` | `users.requestReturn` | connecté |  | returnSchema | components/account/account-sections.tsx, components/account/account-shell.tsx, components/layout/footer.tsx (+1) | consommée |
| GET | `/account/returns/policy` | `users.policy` | connecté |  | returnSchema | components/account/account-sections.tsx | consommée |
| GET | `/admin/analytics/events` | `analytics.events` | permission | dashboard.read | eventsQuery | components/admin/pages/monitoring.tsx | consommée |
| GET | `/admin/analytics/summary` | `analytics.summary` | permission | dashboard.read | summaryQuery | components/admin/pages/monitoring.tsx | consommée |
| GET | `/admin/announcements` | `admin-content.announcements` | permission | content.write | announcementSchema | — | non consommée (à vérifier) |
| POST | `/admin/announcements` | `admin-content.createAnnouncement` | permission | content.write | announcementSchema | — | non consommée (à vérifier) |
| DELETE | `/admin/announcements/:id` | `admin-content.deleteAnnouncement` | permission | content.write |  | — | non consommée (à vérifier) |
| PUT | `/admin/announcements/:id` | `admin-content.updateAnnouncement` | permission | content.write | announcementSchema | — | non consommée (à vérifier) |
| GET | `/admin/attributes` | `admin-catalog.attributes` | permission | catalog.read |  | components/admin/pages/catalog-config.tsx, components/admin/pages/products.tsx, components/admin/shell.tsx | consommée |
| POST | `/admin/attributes` | `admin-catalog.createAttribute` | permission | catalog.write | attributeSchema | components/admin/pages/catalog-config.tsx, components/admin/pages/products.tsx, components/admin/shell.tsx | consommée |
| PUT | `/admin/attributes/:id` | `admin-catalog.updateAttribute` | permission | catalog.write | attributeSchema | components/admin/pages/catalog-config.tsx | consommée |
| GET | `/admin/audit` | `admin-settings.auditLog` | permission | audit.read | adminListQuery | components/admin/pages/config.tsx, components/admin/shell.tsx | consommée |
| GET | `/admin/brands` | `admin-catalog.brands` | permission | catalog.read | brandSchema | components/admin/pages/catalog-config.tsx, components/admin/pages/products.tsx, components/admin/shell.tsx | consommée |
| POST | `/admin/brands` | `admin-catalog.createBrand` | permission | catalog.write | brandSchema | components/admin/pages/catalog-config.tsx, components/admin/pages/products.tsx, components/admin/shell.tsx | consommée |
| PUT | `/admin/brands/:id` | `admin-catalog.updateBrand` | permission | catalog.write | brandSchema | components/admin/pages/catalog-config.tsx | consommée |
| GET | `/admin/campaigns` | `admin-content.campaigns` | permission | content.write | campaignSchema | — | non consommée (à vérifier) |
| POST | `/admin/campaigns` | `admin-content.createCampaign` | permission | content.write | campaignSchema | — | non consommée (à vérifier) |
| PUT | `/admin/campaigns/:id` | `admin-content.updateCampaign` | permission | content.write | campaignSchema | — | non consommée (à vérifier) |
| GET | `/admin/categories` | `admin-catalog.categories` | permission | catalog.read |  | components/admin/pages/catalog-config.tsx, components/admin/pages/products.tsx, components/admin/shell.tsx | consommée |
| POST | `/admin/categories` | `admin-catalog.createCategory` | permission | categories.write | categorySchema | components/admin/pages/catalog-config.tsx, components/admin/pages/products.tsx, components/admin/shell.tsx | consommée |
| DELETE | `/admin/categories/:id` | `admin-catalog.deleteCategory` | permission | categories.write |  | components/admin/pages/catalog-config.tsx | consommée |
| PUT | `/admin/categories/:id` | `admin-catalog.updateCategory` | permission | categories.write | categorySchema | components/admin/pages/catalog-config.tsx | consommée |
| GET | `/admin/collections` | `admin-catalog.collections` | permission | catalog.read |  | components/admin/pages/catalog-config.tsx, components/admin/pages/commerce.tsx, components/admin/shell.tsx | consommée |
| POST | `/admin/collections` | `admin-catalog.createCollection` | permission | content.write | collectionSchema | components/admin/pages/catalog-config.tsx, components/admin/pages/commerce.tsx, components/admin/shell.tsx | consommée |
| PUT | `/admin/collections/:id` | `admin-catalog.updateCollection` | permission | content.write | collectionSchema | components/admin/pages/catalog-config.tsx | consommée |
| GET | `/admin/customers` | `admin-ops.customers` | permission | customers.read | adminListQuery | components/admin/pages/people.tsx, components/admin/shell.tsx | consommée |
| GET | `/admin/customers/:id` | `admin-ops.customer` | permission | customers.read |  | app/admin/customers/[id]/page.tsx, components/admin/pages/orders.tsx, components/admin/pages/people.tsx | consommée |
| PATCH | `/admin/customers/:id/status` | `admin-ops.customerStatus` | permission | customers.write | customerStatusSchema | components/admin/pages/people.tsx | consommée |
| GET | `/admin/dashboard` | `admin-ops.dashboard` | permission | dashboard.read |  | components/admin/pages/dashboard.tsx | consommée |
| GET | `/admin/exchange-rates` | `admin-settings.rates` | permission | settings.write | rateSchema | components/admin/pages/config.tsx | consommée |
| POST | `/admin/exchange-rates` | `admin-settings.addRate` | permission | settings.write | rateSchema | components/admin/pages/config.tsx | consommée |
| GET | `/admin/imports` | `admin-ops.importList` | permission | imports.write | importUploadSchema | components/admin/pages/supply.tsx, components/admin/shell.tsx | consommée |
| POST | `/admin/imports` | `admin-ops.importUpload` | permission | imports.write | importUploadSchema | components/admin/pages/supply.tsx, components/admin/shell.tsx | consommée |
| GET | `/admin/imports/:id` | `admin-ops.importGet` | permission | imports.write | importUploadSchema | components/admin/pages/supply.tsx | consommée |
| POST | `/admin/imports/:id/cancel` | `admin-ops.importCancel` | permission | imports.write | adminListQuery | components/admin/pages/supply.tsx | consommée |
| POST | `/admin/imports/:id/commit` | `admin-ops.importCommit` | permission | imports.write |  | components/admin/pages/supply.tsx | consommée |
| GET | `/admin/inventory` | `admin-ops.inventoryList` | permission | inventory.read | adminListQuery | components/admin/pages/supply.tsx, components/admin/shell.tsx | consommée |
| GET | `/admin/inventory/:variantId/movements` | `admin-ops.movements` | permission | inventory.read | stockAdjustSchema | components/admin/pages/supply.tsx | consommée |
| PATCH | `/admin/inventory/:variantId/threshold` | `admin-ops.threshold` | permission | inventory.write | thresholdSchema | components/admin/pages/supply.tsx | consommée |
| POST | `/admin/inventory/adjust` | `admin-ops.adjust` | permission | inventory.write | stockAdjustSchema | components/admin/pages/supply.tsx | consommée |
| GET | `/admin/markets` | `admin-settings.marketList` | permission | settings.write |  | components/admin/pages/config.tsx, components/admin/shell.tsx | consommée |
| POST | `/admin/markets` | `admin-settings.createMarket` | permission | settings.write | marketSchema | components/admin/pages/config.tsx, components/admin/shell.tsx | consommée |
| PUT | `/admin/markets/:id` | `admin-settings.updateMarket` | permission | settings.write | marketSchema | components/admin/pages/config.tsx | consommée |
| GET | `/admin/notifications` | `analytics.list` | permission | dashboard.read |  | components/admin/pages/monitoring.tsx, components/admin/shell.tsx | consommée |
| POST | `/admin/notifications/read` | `analytics.read` | permission | dashboard.read | subscribeSchema | components/admin/pages/monitoring.tsx | consommée |
| GET | `/admin/orders` | `admin-ops.orderList` | permission | orders.read | adminListQuery | components/admin/pages/orders.tsx, components/admin/shell.tsx | consommée |
| GET | `/admin/orders/:id` | `admin-ops.order` | permission | orders.read |  | app/admin/orders/[id]/page.tsx, components/admin/pages/orders.tsx, components/admin/pages/people.tsx | consommée |
| POST | `/admin/orders/:id/notes` | `admin-ops.note` | permission | orders.write | orderNoteSchema | components/admin/pages/orders.tsx | consommée |
| POST | `/admin/orders/:id/shipments` | `admin-ops.createShipment` | permission | orders.write | shipmentSchema | components/admin/pages/orders.tsx | consommée |
| POST | `/admin/orders/:id/transition` | `admin-ops.transition` | permission | orders.write | orderTransitionSchema | components/admin/pages/orders.tsx | consommée |
| GET | `/admin/pages` | `admin-content.pages` | permission | content.write | pageSchema | — | non consommée (à vérifier) |
| POST | `/admin/pages` | `admin-content.createPage` | permission | content.write | pageSchema | — | non consommée (à vérifier) |
| PUT | `/admin/pages/:id` | `admin-content.updatePage` | permission | content.write | pageSchema | — | non consommée (à vérifier) |
| GET | `/admin/payment-account` | `beneficiary.get` | permission | admins.manage | beneficiarySchema | components/admin/pages/monitoring.tsx, components/admin/shell.tsx | consommée |
| PUT | `/admin/payment-account` | `beneficiary.update` | permission | admins.manage | beneficiarySchema | components/admin/pages/monitoring.tsx, components/admin/shell.tsx | consommée |
| GET | `/admin/permissions` | `admin-settings.permissions` | permission | admins.manage | roleSchema | components/admin/pages/config.tsx | consommée |
| GET | `/admin/products` | `admin-catalog.list` | permission | catalog.read | adminListQuery | components/admin/pages/catalog-config.tsx, components/admin/pages/products.tsx, components/admin/shell.tsx | consommée |
| POST | `/admin/products` | `admin-catalog.create` | permission | catalog.write | productUpsertSchema | components/admin/pages/catalog-config.tsx, components/admin/pages/products.tsx, components/admin/shell.tsx | consommée |
| DELETE | `/admin/products/:id` | `admin-catalog.remove` | permission | catalog.publish |  | app/admin/products/[id]/page.tsx, components/admin/pages/dashboard.tsx, components/admin/pages/people.tsx (+2) | consommée |
| GET | `/admin/products/:id` | `admin-catalog.get` | permission | catalog.read | productUpsertSchema | app/admin/products/[id]/page.tsx, components/admin/pages/dashboard.tsx, components/admin/pages/people.tsx (+2) | consommée |
| PUT | `/admin/products/:id` | `admin-catalog.update` | permission | catalog.write | productUpsertSchema | app/admin/products/[id]/page.tsx, components/admin/pages/dashboard.tsx, components/admin/pages/people.tsx (+2) | consommée |
| POST | `/admin/products/:id/archive` | `admin-catalog.archive` | permission | catalog.publish |  | — | non consommée (à vérifier) |
| POST | `/admin/products/:id/duplicate` | `admin-catalog.duplicate` | permission | catalog.write |  | — | non consommée (à vérifier) |
| GET | `/admin/products/:id/publication-check` | `admin-catalog.check` | permission | catalog.read | productUpsertSchema | components/admin/pages/products.tsx | consommée |
| POST | `/admin/products/:id/publish` | `admin-catalog.publish` | permission | catalog.publish |  | — | non consommée (à vérifier) |
| POST | `/admin/products/:id/unpublish` | `admin-catalog.unpublish` | permission | catalog.publish |  | — | non consommée (à vérifier) |
| GET | `/admin/products/export.csv` | `admin-catalog.export` | permission | catalog.read |  | components/admin/pages/products.tsx | consommée |
| GET | `/admin/promotions` | `admin-content.promotions` | permission | promotions.write |  | components/admin/pages/commerce.tsx, components/admin/shell.tsx | consommée |
| POST | `/admin/promotions` | `admin-content.createPromotion` | permission | promotions.write | promotionSchema | components/admin/pages/commerce.tsx, components/admin/shell.tsx | consommée |
| PUT | `/admin/promotions/:id` | `admin-content.updatePromotion` | permission | promotions.write | promotionSchema | components/admin/pages/commerce.tsx | consommée |
| GET | `/admin/push/key` | `analytics.key` | permission | dashboard.read | subscribeSchema | components/admin/pwa.ts | consommée |
| DELETE | `/admin/push/subscribe` | `analytics.unsubscribe` | permission | dashboard.read | unsubscribeSchema | components/admin/pwa.ts | consommée |
| POST | `/admin/push/subscribe` | `analytics.subscribe` | permission | dashboard.read | subscribeSchema | components/admin/pwa.ts | consommée |
| POST | `/admin/refunds` | `admin-ops.refund` | permission | orders.refund | refundSchema | components/admin/pages/orders.tsx | consommée |
| GET | `/admin/returns` | `admin-ops.returnList` | permission | returns.write |  | components/admin/pages/people.tsx, components/admin/shell.tsx | consommée |
| POST | `/admin/returns/:id/transition` | `admin-ops.returnTransition` | permission | returns.write | returnTransitionSchema / adminListQuery | components/admin/pages/people.tsx | consommée |
| GET | `/admin/reviews` | `admin-content.reviewList` | permission | reviews.moderate |  | components/admin/pages/people.tsx, components/admin/shell.tsx | consommée |
| PATCH | `/admin/reviews/:id` | `admin-content.moderate` | permission | reviews.moderate | reviewModerationSchema | components/admin/pages/people.tsx | consommée |
| GET | `/admin/roles` | `admin-settings.roles` | permission | admins.manage | roleSchema | components/admin/pages/config.tsx | consommée |
| POST | `/admin/roles` | `admin-settings.saveRole` | permission | admins.manage | roleSchema | components/admin/pages/config.tsx | consommée |
| GET | `/admin/sections` | `admin-content.sections` | permission | content.write | sectionSchema | — | non consommée (à vérifier) |
| POST | `/admin/sections` | `admin-content.createSection` | permission | content.write | sectionSchema | — | non consommée (à vérifier) |
| PUT | `/admin/sections/:id` | `admin-content.updateSection` | permission | content.write | sectionSchema | — | non consommée (à vérifier) |
| GET | `/admin/settings` | `admin-settings.settings` | permission | settings.write | settingSchema | components/admin/pages/config.tsx, components/admin/shell.tsx | consommée |
| PUT | `/admin/settings/:key` | `admin-settings.setSetting` | permission | settings.write | settingSchema | components/admin/pages/config.tsx | consommée |
| POST | `/admin/shipments/:id/events` | `admin-ops.shipmentEvent` | permission | orders.write | shipmentEventSchema | components/admin/pages/orders.tsx | consommée |
| POST | `/admin/shipping/methods` | `admin-settings.createMethod` | permission | settings.write | methodSchema | components/admin/pages/config.tsx | consommée |
| PUT | `/admin/shipping/methods/:id` | `admin-settings.updateMethod` | permission | settings.write | methodSchema | components/admin/pages/config.tsx | consommée |
| POST | `/admin/shipping/zones` | `admin-settings.createZone` | permission | settings.write | zoneSchema | components/admin/pages/config.tsx | consommée |
| PUT | `/admin/shipping/zones/:id` | `admin-settings.updateZone` | permission | settings.write | zoneSchema | components/admin/pages/config.tsx | consommée |
| POST | `/admin/sources` | `admin-ops.createSource` | permission | suppliers.write | sourceSchema | components/admin/pages/supply.tsx | consommée |
| PUT | `/admin/sources/:id` | `admin-ops.updateSource` | permission | suppliers.write | sourceSchema | components/admin/pages/supply.tsx | consommée |
| GET | `/admin/staff` | `admin-settings.staff` | permission | admins.manage | staffSchema | components/admin/pages/config.tsx, components/admin/shell.tsx | consommée |
| POST | `/admin/staff` | `admin-settings.createStaff` | permission | admins.manage | staffSchema | components/admin/pages/config.tsx, components/admin/shell.tsx | consommée |
| PUT | `/admin/staff/:id` | `admin-settings.updateStaff` | permission | admins.manage | staffRolesSchema | components/admin/pages/config.tsx | consommée |
| GET | `/admin/suppliers` | `admin-ops.suppliers` | permission | suppliers.write |  | components/admin/pages/supply.tsx, components/admin/shell.tsx | consommée |
| POST | `/admin/suppliers` | `admin-ops.createSupplier` | permission | suppliers.write | supplierSchema | components/admin/pages/supply.tsx, components/admin/shell.tsx | consommée |
| GET | `/admin/suppliers/:id` | `admin-ops.supplier` | permission | suppliers.write |  | app/admin/suppliers/[id]/page.tsx, components/admin/pages/supply.tsx | consommée |
| PUT | `/admin/suppliers/:id` | `admin-ops.updateSupplier` | permission | suppliers.write | supplierSchema | app/admin/suppliers/[id]/page.tsx, components/admin/pages/supply.tsx | consommée |
| GET | `/admin/synonyms` | `admin-content.synonyms` | permission | translations.write | synonymSchema | components/admin/pages/commerce.tsx | consommée |
| POST | `/admin/synonyms` | `admin-content.createSynonym` | permission | translations.write | synonymSchema | components/admin/pages/commerce.tsx | consommée |
| DELETE | `/admin/synonyms/:id` | `admin-content.deleteSynonym` | permission | translations.write |  | components/admin/pages/commerce.tsx | consommée |
| GET | `/admin/translations/missing` | `admin-content.missing` | permission | translations.write |  | components/admin/pages/commerce.tsx | consommée |
| POST | `/analytics/track` | `analytics.track` | public |  | trackSchema | — | non consommée (à vérifier) |
| GET | `/auth/admin-access` | `auth.adminAccessStatus` | connecté |  | adminCodeSchema | components/admin/shell.tsx | consommée |
| POST | `/auth/admin-code` | `auth.requestAdminCode` | connecté |  | adminCodeSchema | components/admin/code-gate.test.tsx, components/admin/code-gate.tsx | consommée |
| POST | `/auth/admin-code/verify` | `auth.verifyAdminCode` | connecté |  | adminCodeSchema | components/admin/code-gate.test.tsx, components/admin/code-gate.tsx | consommée |
| POST | `/auth/email/resend` | `auth.resend` | connecté |  |  | components/account/resend-verification.tsx | consommée |
| POST | `/auth/email/verify` | `auth.verify` | public |  | tokenSchema | components/auth/password-reset.tsx | consommée |
| POST | `/auth/google` | `auth.google` | connecté |  | googleSchema | components/auth/google-button.tsx | consommée |
| GET | `/auth/google/config` | `auth.googleConfig` | public |  | googleSchema | components/auth/google-button.tsx | consommée |
| POST | `/auth/login` | `auth.login` | connecté |  | loginSchema | components/auth/login-form.tsx | consommée |
| POST | `/auth/logout` | `auth.logout` | public |  |  | components/account/account-shell.tsx, components/admin/shell.tsx | consommée |
| GET | `/auth/me` | `auth.me` | connecté |  |  | hooks/use-session.ts | consommée |
| POST | `/auth/merge` | `auth.merge` | connecté |  | mergeSchema | hooks/use-auth-success.ts | consommée |
| POST | `/auth/password` | `auth.changePassword` | connecté |  | changePasswordSchema | components/account/account-sections.tsx | consommée |
| POST | `/auth/password/forgot` | `auth.forgot` | connecté |  | forgotPasswordSchema | components/auth/password-reset.tsx | consommée |
| POST | `/auth/password/reset` | `auth.reset` | connecté |  | resetPasswordSchema | components/auth/password-reset.tsx | consommée |
| POST | `/auth/refresh` | `auth.refresh` | connecté |  |  | — | non consommée (à vérifier) |
| POST | `/auth/register` | `auth.register` | connecté |  | registerSchema | components/auth/register-form.tsx | consommée |
| DELETE | `/auth/sessions` | `auth.revokeOthers` | connecté |  | changePasswordSchema | components/account/account-sections.tsx | consommée |
| GET | `/auth/sessions` | `auth.sessions` | connecté |  |  | components/account/account-sections.tsx | consommée |
| DELETE | `/auth/sessions/:id` | `auth.revoke` | connecté |  | changePasswordSchema | components/account/account-sections.tsx | consommée |
| GET | `/brands` | `catalog.brands` | public |  | productListQuery | — | non consommée (à vérifier) |
| GET | `/cart` | `cart.get` | public |  | cartItemSchema | hooks/use-cart.ts, i18n/routing.ts | consommée |
| POST | `/cart/items` | `cart.add` | public |  | cartItemSchema | hooks/use-cart.ts | consommée |
| DELETE | `/cart/items/:variantId` | `cart.remove` | public |  | cartPromoSchema | hooks/use-cart.ts | consommée |
| PATCH | `/cart/items/:variantId` | `cart.update` | public |  | cartQuantitySchema | hooks/use-cart.ts | consommée |
| DELETE | `/cart/promotion` | `cart.removePromo` | public |  |  | hooks/use-cart.ts | consommée |
| PUT | `/cart/promotion` | `cart.promo` | public |  | cartPromoSchema | hooks/use-cart.ts | consommée |
| GET | `/categories` | `catalog.categories` | public |  |  | services/queries.ts | consommée |
| GET | `/categories/:slug` | `catalog.category` | public |  | productListQuery | app/[locale]/(shop)/category/[slug]/page.tsx | consommée |
| POST | `/checkout` | `checkout.place` | public |  | checkoutSchema | components/checkout/checkout-form.tsx, components/product/compare-bar.tsx, components/product/purchase-panel.tsx (+2) | consommée |
| GET | `/checkout/shipping-options` | `checkout.options` | public |  | checkoutSchema | components/checkout/checkout-form.tsx | consommée |
| GET | `/content/announcements` | `content.announcements` | public |  |  | services/queries.ts | consommée |
| GET | `/content/articles` | `content.articles` | public |  | contactSchema | app/[locale]/(shop)/news/page.tsx | consommée |
| GET | `/content/articles/:slug` | `content.article` | public |  | contactSchema | app/[locale]/(shop)/news/[slug]/page.tsx | consommée |
| GET | `/content/collections` | `content.collections` | public |  |  | services/queries.ts | consommée |
| POST | `/content/contact` | `content.contact` | public |  | contactSchema | components/content/contact-form.tsx | consommée |
| GET | `/content/home` | `content.home` | public |  |  | app/[locale]/(shop)/page.tsx, services/snapshot.ts | consommée |
| GET | `/content/pages/:slug` | `content.page` | public |  |  | app/[locale]/(shop)/page/[slug]/page.tsx | consommée |
| GET | `/content/trust` | `content.trust` | public |  |  | services/queries.ts | consommée |
| GET | `/health` | `health.health` | public |  |  | — | non consommée (à vérifier) |
| GET | `/markets` | `catalog.marketsList` | public |  |  | services/queries.ts | consommée |
| GET | `/orders` | `orders.list` | connecté |  | paginationSchema | components/account/account-sections.tsx, components/account/orders-list.tsx | consommée |
| GET | `/orders/:number` | `orders.get` | public |  |  | components/account/account-sections.tsx, components/account/orders-list.tsx, components/order/order-tracking.tsx | consommée |
| POST | `/orders/:number/cancel` | `orders.cancel` | connecté |  |  | components/order/order-detail.tsx | consommée |
| POST | `/orders/:number/pay` | `orders.payAgain` | public |  | payAgainSchema | components/checkout/payment-result.tsx, components/order/order-detail.tsx | consommée |
| GET | `/orders/:number/payment-status` | `orders.paymentStatus` | public |  | payAgainSchema | components/checkout/payment-result.tsx | consommée |
| GET | `/payments/methods` | `payments.methods` | public |  |  | components/checkout/checkout-form.tsx | consommée |
| GET | `/payments/test/info` | `payments.testInfo` | public |  | simulateSchema | components/checkout/test-payment.tsx | consommée |
| POST | `/payments/test/simulate` | `payments.simulate` | public |  | simulateSchema | components/checkout/test-payment.tsx | consommée |
| POST | `/payments/webhooks/:provider` | `payments.webhook` | public |  | simulateSchema | — | non consommée (à vérifier) |
| GET | `/products` | `catalog.list` | public |  | productListQuery | components/catalog/listing.tsx, components/lists/wishlist-page.tsx, services/snapshot.ts | consommée |
| GET | `/products/:id/related` | `catalog.related` | public |  |  | app/[locale]/(shop)/product/[slug]/page.tsx, components/cart/added-to-cart.tsx, components/cart/cart-page.tsx | consommée |
| GET | `/products/:slug` | `catalog.detail` | public |  |  | app/api/snapshot/[...path]/route.ts, app/[locale]/(shop)/product/[slug]/page.tsx, components/lists/compare-page.tsx (+1) | consommée |
| GET | `/products/compare` | `catalog.compare` | public |  |  | app/api/snapshot/[...path]/route.ts, components/lists/compare-page.tsx, hooks/use-settings.ts | consommée |
| PATCH | `/reviews/:id` | `reviews.update` | connecté |  | reviewSchema | components/account/account-sections.tsx | consommée |
| POST | `/reviews/:id/report` | `reviews.report` | connecté |  | reportSchema | components/product/reviews.tsx | consommée |
| GET | `/reviews/mine` | `reviews.mine` | connecté |  | reviewSchema | components/account/account-sections.tsx | consommée |
| GET | `/reviews/product/:productId` | `reviews.list` | public |  | listQuery | components/product/reviews.tsx | consommée |
| POST | `/reviews/product/:productId` | `reviews.create` | connecté |  | reviewSchema | components/product/reviews.tsx | consommée |
| GET | `/reviews/product/:productId/eligibility` | `reviews.eligibility` | connecté |  | reviewSchema | components/product/reviews.tsx | consommée |
| GET | `/search/suggest` | `catalog.suggest` | public |  |  | components/layout/header-search.tsx | consommée |
| GET | `/sitemap` | `catalog.sitemap` | public |  |  | — | non consommée (à vérifier) |
| GET | `/wishlist` | `wishlist.lists` | connecté |  | nameSchema | components/account/account-shell.tsx, components/layout/drill-menu-links.ts, components/layout/footer.tsx (+3) | consommée |
| GET | `/wishlist/ids` | `wishlist.ids` | connecté |  | nameSchema | hooks/use-wishlist.ts | consommée |
| POST | `/wishlist/items` | `wishlist.add` | connecté |  | addSchema | hooks/use-wishlist.ts | consommée |
| DELETE | `/wishlist/items/:productId` | `wishlist.removeItem` | connecté |  | moveSchema | components/lists/wishlist-page.tsx, hooks/use-wishlist.ts | consommée |
| POST | `/wishlist/items/move` | `wishlist.move` | connecté |  | moveSchema | components/lists/wishlist-page.tsx | consommée |
| POST | `/wishlist/lists` | `wishlist.create` | connecté |  | nameSchema | components/lists/wishlist-page.tsx | consommée |
| DELETE | `/wishlist/lists/:id` | `wishlist.remove` | connecté |  | addSchema | components/lists/wishlist-page.tsx | consommée |
| PATCH | `/wishlist/lists/:id` | `wishlist.rename` | connecté |  | nameSchema | components/lists/wishlist-page.tsx | consommée |

## Appels frontend sans route correspondante (à vérifier)

- `? /admin/icon-192.png` — apps/storefront/src/app/admin/layout.tsx
- `? /admin/manifest.webmanifest` — apps/storefront/src/app/admin/layout.tsx
- `? /admin` — apps/storefront/src/hooks/use-auth-success.ts
- `? /promotions` — apps/storefront/src/i18n/routing.ts
- `? /account/orders/[number]` — apps/storefront/src/i18n/routing.ts
- `? /account` — apps/storefront/src/i18n/routing.ts
- `? /account/orders` — apps/storefront/src/i18n/routing.ts
- `? /account/security` — apps/storefront/src/i18n/routing.ts
- `? /account/reviews` — apps/storefront/src/i18n/routing.ts
- `PUT /admin/${def.path}/${editing.id}` — apps/storefront/src/components/admin/pages/commerce.tsx
- `POST /admin/${def.path}` — apps/storefront/src/components/admin/pages/commerce.tsx
- `DELETE /admin/${def.path}/${id}` — apps/storefront/src/components/admin/pages/commerce.tsx
- `? /admin/${def.path}` — apps/storefront/src/components/admin/pages/commerce.tsx
- `? /admin/${def.path}/${editing.id}` — apps/storefront/src/components/admin/pages/commerce.tsx
- `? /admin/${def.path}/${id}` — apps/storefront/src/components/admin/pages/commerce.tsx
- `POST /admin/products/${id}/${a}` — apps/storefront/src/components/admin/pages/products.tsx
- `? /admin/products/${id}/${a}` — apps/storefront/src/components/admin/pages/products.tsx
- `? /admin/sw.js` — apps/storefront/src/components/admin/pwa.ts
- `? /admin/` — apps/storefront/src/components/admin/pwa.ts
- `? /admin/analytics` — apps/storefront/src/components/admin/shell.tsx
- `? /admin/content` — apps/storefront/src/components/admin/shell.tsx
- `? /admin/search` — apps/storefront/src/components/admin/shell.tsx
- `? /admin/rates` — apps/storefront/src/components/admin/shell.tsx
- `? /compare` — apps/storefront/src/i18n/routing.ts
- `? /search` — apps/storefront/src/i18n/routing.ts
- `? /meilleures-ventes` — apps/storefront/src/i18n/routing.ts

## Limites

- Les colonnes *Réponse*, *Tests* et le comportement réel (validation, erreurs, mobile) ne se déduisent pas du code statique : voir AUDIT-COMPLET.md.
- Les appels construits dynamiquement (concaténation hors gabarit) échappent à l'analyse.
