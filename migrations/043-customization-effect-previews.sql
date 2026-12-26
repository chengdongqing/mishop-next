-- Display previews only, never a production asset or a buyer original.
CREATE TABLE customization_effect_previews (
  preview_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  user_id INT NOT NULL, product_id INT NOT NULL, sku_id INT NOT NULL,
  line_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  design_revision CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  bytes MEDIUMBLOB NOT NULL, width INT UNSIGNED NOT NULL, height INT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY customization_effect_line(user_id,sku_id,line_key),
  INDEX customization_effect_expiry(created_at),
  CHECK (OCTET_LENGTH(bytes) <= 524288),
  CHECK (width BETWEEN 1 AND 1024 AND height BETWEEN 1 AND 1024)
) ENGINE=InnoDB;
-- Explicit item association prevents retroactively attaching to historical orders.
CREATE TABLE customization_effect_preview_orders (
  preview_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  order_id BIGINT UNSIGNED NOT NULL, order_item_id BIGINT UNSIGNED PRIMARY KEY,
  INDEX customization_effect_order(order_id,order_item_id),
  INDEX customization_effect_preview_link(preview_id),
  CONSTRAINT customization_effect_preview_link_fk FOREIGN KEY(preview_id)
    REFERENCES customization_effect_previews(preview_id) ON DELETE RESTRICT
) ENGINE=InnoDB;
