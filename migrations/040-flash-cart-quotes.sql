-- Bind an ordinary cart line to a server-validated flash quotation, not a reservation.
-- Order allocation becomes per event item: one mixed checkout may allocate several offers.
-- Existing one-off direct purchases keep their original allocation and idempotency keys.
ALTER TABLE cart_items
  ADD COLUMN flash_item_id BIGINT UNSIGNED NULL,
  ADD COLUMN flash_unit_price DECIMAL(10,2) NULL,
  ADD CONSTRAINT flash_cart_quote_pair CHECK (
    (flash_item_id IS NULL AND flash_unit_price IS NULL) OR
    (flash_item_id IS NOT NULL AND flash_item_id > 0 AND flash_unit_price IS NOT NULL AND flash_unit_price > 0 AND line_key = '')
  );
ALTER TABLE flash_sale_allocations
  DROP INDEX flash_order,
  ADD UNIQUE KEY flash_order_item (order_id,item_id);
