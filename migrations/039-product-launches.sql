-- A launch is a publication embargo on an existing product, not a discount or SKU.
-- Null state is ordinary commerce. Paused state deliberately blocks purchases.
ALTER TABLE products
  ADD COLUMN launch_status ENUM('scheduled','paused') NULL,
  ADD COLUMN launch_starts_at DATETIME(3) NULL,
  ADD INDEX products_launch_status_time_idx (launch_status,enabled,launch_starts_at),
  ALGORITHM=INPLACE, LOCK=NONE;
