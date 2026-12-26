-- Existing SKU combinations were previously immutable. Start their identity
-- revision at 1; pre-existing cart rows retain that baseline.
ALTER TABLE product_skus ADD COLUMN attribute_revision INT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE cart_items ADD COLUMN attribute_revision INT UNSIGNED NOT NULL DEFAULT 1;
-- Do not reconstruct old order attributes from today's catalog.
ALTER TABLE order_items ADD COLUMN sku_attributes JSON NULL AFTER sku_name;
