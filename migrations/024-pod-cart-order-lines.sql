-- Existing MySQL installations: backup and quiesce web + worker first.
-- Check SHOW INDEX FROM cart_items/order_items if schema was created manually.
-- Drizzle's previous unique names are cart_items_user_id_sku_id_unique
-- and order_items_order_id_sku_id_unique; do not continue if absent.
-- MySQL DDL commits independently; verify each table before enabling checkout.
ALTER TABLE cart_items
  ADD COLUMN line_key VARCHAR(64) NOT NULL DEFAULT '' AFTER sku_id,
  ADD COLUMN customization JSON NULL AFTER line_key,
  DROP INDEX cart_items_user_id_sku_id_unique,
  ADD UNIQUE KEY cart_items_user_id_sku_id_line_key_unique (user_id, sku_id, line_key);
ALTER TABLE order_items
  ADD COLUMN line_key VARCHAR(64) NOT NULL DEFAULT '' AFTER sku_id,
  ADD COLUMN customization JSON NULL AFTER line_key,
  DROP INDEX order_items_order_id_sku_id_unique,
  ADD UNIQUE KEY order_items_order_id_sku_id_line_key_unique (order_id, sku_id, line_key);
