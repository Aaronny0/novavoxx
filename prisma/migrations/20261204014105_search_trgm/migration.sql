-- Recherche : tolérance aux fautes (trigrammes) et normalisation des accents.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

CREATE INDEX IF NOT EXISTS product_translations_search_trgm
  ON product_translations USING gin ("searchText" gin_trgm_ops);

-- Garde-fous de cohérence que Prisma ne sait pas exprimer.
ALTER TABLE inventories ADD CONSTRAINT inventories_quantity_nonneg CHECK (quantity >= 0);
ALTER TABLE inventories ADD CONSTRAINT inventories_reserved_valid CHECK (reserved >= 0 AND reserved <= quantity);
ALTER TABLE cart_items ADD CONSTRAINT cart_items_quantity_pos CHECK (quantity > 0);
ALTER TABLE order_lines ADD CONSTRAINT order_lines_quantity_pos CHECK (quantity > 0);
ALTER TABLE reviews ADD CONSTRAINT reviews_rating_range CHECK (rating BETWEEN 1 AND 5);
ALTER TABLE product_variants ADD CONSTRAINT product_variants_price_nonneg CHECK ("priceAmount" >= 0);
ALTER TABLE payments ADD CONSTRAINT payments_refund_le_amount CHECK ("refundedAmount" <= amount);
