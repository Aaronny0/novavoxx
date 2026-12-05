-- CreateIndex
CREATE UNIQUE INDEX "addresses_one_default" ON "addresses"("userId") WHERE ("isDefault");

-- CreateIndex
CREATE UNIQUE INDEX "markets_one_default" ON "markets"("isDefault") WHERE ("isDefault");

-- CreateIndex
CREATE INDEX "orders_pending_reservation" ON "orders"("reservationExpiresAt") WHERE (status = 'PENDING_PAYMENT');

-- CreateIndex
CREATE UNIQUE INDEX "product_sources_one_primary_product" ON "product_sources"("productId") WHERE ("isPrimary" AND "variantId" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "product_sources_one_primary_variant" ON "product_sources"("productId", "variantId") WHERE ("isPrimary" AND "variantId" IS NOT NULL);

-- CreateIndex
CREATE UNIQUE INDEX "product_variants_one_default" ON "product_variants"("productId") WHERE ("isDefault");

-- CreateIndex
CREATE UNIQUE INDEX "wishlist_lists_one_default" ON "wishlist_lists"("userId") WHERE ("isDefault");

