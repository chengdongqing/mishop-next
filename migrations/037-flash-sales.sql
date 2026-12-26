-- Additive flash sale schema. Inventory truth remains transactional MySQL.
CREATE TABLE IF NOT EXISTS flash_sale_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(120) NOT NULL,
  starts_at DATETIME(3) NOT NULL,
  ends_at DATETIME(3) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  INDEX flash_sale_window (enabled, starts_at, ends_at),
  CHECK (ends_at > starts_at)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS flash_sale_items (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  session_id BIGINT UNSIGNED NOT NULL,
  sku_id BIGINT UNSIGNED NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  capacity INT UNSIGNED NOT NULL,
  reserved INT UNSIGNED NOT NULL DEFAULT 0,
  per_user_limit INT UNSIGNED NULL,
  UNIQUE KEY flash_session_sku (session_id,sku_id),
  INDEX flash_sku (sku_id,session_id),
  CONSTRAINT flash_item_session FOREIGN KEY (session_id) REFERENCES flash_sale_sessions(id),
  CHECK (price > 0), CHECK (capacity > 0), CHECK (reserved <= capacity),
  CHECK (per_user_limit IS NULL OR per_user_limit > 0)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS flash_sale_allocations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  item_id BIGINT UNSIGNED NOT NULL,
  user_id INT NOT NULL,
  request_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  request_digest CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  activity_title VARCHAR(120) NOT NULL,
  sku_id BIGINT UNSIGNED NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  ordinary_price DECIMAL(10,2) NOT NULL,
  activity_starts_at DATETIME(3) NOT NULL,
  activity_ends_at DATETIME(3) NOT NULL,
  released_at DATETIME(3) NULL,
  UNIQUE KEY flash_order (order_id),
  UNIQUE KEY flash_user_request (user_id,request_key),
  INDEX flash_user_limit (item_id,user_id,released_at),
  CONSTRAINT flash_allocation_item FOREIGN KEY (item_id) REFERENCES flash_sale_items(id),
  CHECK (quantity > 0)
) ENGINE=InnoDB;
