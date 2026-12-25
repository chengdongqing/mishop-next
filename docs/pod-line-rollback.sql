-- Manual rollback ONLY after disabling POD checkout, quiescing writers and backup.
-- Abort before either ALTER if these queries show nonzero rows. Never drop
-- an existing personalized order snapshot or silently merge customized carts.
SELECT COUNT(*) AS customized_cart_rows FROM cart_items WHERE line_key <> '' OR customization IS NOT NULL;
SELECT COUNT(*) AS customized_order_rows FROM order_items WHERE line_key <> '' OR customization IS NOT NULL;
-- When BOTH counts = 0 only:
-- ALTER TABLE cart_items DROP INDEX cart_items_user_id_sku_id_line_key_unique,
--   ADD UNIQUE KEY cart_items_user_id_sku_id_unique (user_id,sku_id),
--   DROP COLUMN customization, DROP COLUMN line_key;
-- ALTER TABLE order_items DROP INDEX order_items_order_id_sku_id_line_key_unique,
--   ADD UNIQUE KEY order_items_order_id_sku_id_unique (order_id,sku_id),
--   DROP COLUMN customization, DROP COLUMN line_key;
-- If any custom rows exist, disable the plugin and retain additive schema.
