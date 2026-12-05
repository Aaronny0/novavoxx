-- Garde-fous sur les montants et les taux (Prisma ne sait pas déclarer les CHECK ; il ne les supprime pas non plus).
-- Montants en unités mineures ; taux et pourcentages en points de base (10 000 = 100 %).

ALTER TABLE orders
  ADD CONSTRAINT orders_amounts_nonneg CHECK (subtotal >= 0 AND "discountTotal" >= 0 AND "shippingTotal" >= 0 AND "taxTotal" >= 0 AND total >= 0);

ALTER TABLE order_lines
  ADD CONSTRAINT order_lines_unit_price_nonneg CHECK ("unitPrice" >= 0),
  ADD CONSTRAINT order_lines_unit_discount_range CHECK ("unitDiscount" >= 0 AND "unitDiscount" <= "unitPrice"),
  ADD CONSTRAINT order_lines_tax_nonneg CHECK ("taxAmount" >= 0),
  ADD CONSTRAINT order_lines_total_nonneg CHECK (total >= 0);

ALTER TABLE payments
  ADD CONSTRAINT payments_amount_pos CHECK (amount > 0),
  ADD CONSTRAINT payments_refunded_nonneg CHECK ("refundedAmount" >= 0);

ALTER TABLE refunds ADD CONSTRAINT refunds_amount_pos CHECK (amount > 0);

ALTER TABLE return_lines ADD CONSTRAINT return_lines_quantity_pos CHECK (quantity > 0);

ALTER TABLE tax_rates ADD CONSTRAINT tax_rates_rate_range CHECK ("rateBps" BETWEEN 0 AND 10000);

ALTER TABLE shipping_methods
  ADD CONSTRAINT shipping_methods_price_nonneg CHECK ("priceAmount" >= 0),
  ADD CONSTRAINT shipping_methods_free_over_nonneg CHECK ("freeOverAmount" IS NULL OR "freeOverAmount" >= 0),
  ADD CONSTRAINT shipping_methods_days_range CHECK ("minDays" >= 0 AND "maxDays" >= "minDays");

ALTER TABLE promotions
  ADD CONSTRAINT promotions_value_nonneg CHECK (value >= 0),
  ADD CONSTRAINT promotions_percentage_max CHECK (type <> 'PERCENTAGE' OR value <= 10000),
  ADD CONSTRAINT promotions_dates_order CHECK ("endsAt" IS NULL OR "endsAt" > "startsAt");

ALTER TABLE exchange_rates ADD CONSTRAINT exchange_rates_rate_pos CHECK (rate > 0);

ALTER TABLE inventories ADD CONSTRAINT inventories_alert_threshold_nonneg CHECK ("alertThreshold" >= 0);

ALTER TABLE product_sources ADD CONSTRAINT product_sources_cost_nonneg CHECK ("costAmount" IS NULL OR "costAmount" >= 0);

ALTER TABLE promotion_redemptions ADD CONSTRAINT promotion_redemptions_amount_nonneg CHECK (amount >= 0);

ALTER TABLE wishlist_items ADD CONSTRAINT wishlist_items_price_nonneg CHECK ("priceAtAdd" >= 0);
