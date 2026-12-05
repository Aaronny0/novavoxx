-- Une commande gratuite (promotion à 100 % + livraison offerte) produit un paiement à 0 : on autorise 0, pas les montants négatifs.
ALTER TABLE payments DROP CONSTRAINT payments_amount_pos;
ALTER TABLE payments ADD CONSTRAINT payments_amount_nonneg CHECK (amount >= 0);
