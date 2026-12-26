-- Buyer visibility only. Retains financial, review, fulfillment, and after-sale records.
ALTER TABLE orders ADD COLUMN buyer_hidden_at TIMESTAMP NULL DEFAULT NULL;
