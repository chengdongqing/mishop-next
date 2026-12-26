-- Private buyer images: never use the publicly addressable customization_media table.
CREATE TABLE customization_buyer_uploads (
  upload_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  user_id INT NOT NULL, product_id INT NOT NULL, sku_id INT NOT NULL,
  design_revision CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  artwork_id INT UNSIGNED NOT NULL, template_id INT UNSIGNED NOT NULL, layer_id INT UNSIGNED NOT NULL,
  original_mime VARCHAR(32) NOT NULL, original_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  original_bytes LONGBLOB NOT NULL,
  print_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  print_bytes LONGBLOB NOT NULL, width INT UNSIGNED NOT NULL, height INT UNSIGNED NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), expires_at TIMESTAMP(3) NOT NULL,
  INDEX buyer_upload_owner(user_id,expires_at), INDEX buyer_upload_expiry(expires_at)
) ENGINE=InnoDB;
CREATE TABLE customization_buyer_upload_orders (
  upload_id CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  order_id INT NOT NULL, order_item_id BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY(upload_id,order_item_id), INDEX buyer_upload_order(order_id,order_item_id),
  CONSTRAINT buyer_upload_order_media_fk FOREIGN KEY(upload_id) REFERENCES customization_buyer_uploads(upload_id) ON DELETE RESTRICT
) ENGINE=InnoDB;
