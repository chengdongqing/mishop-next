-- Built-in customization association; not a second product catalog.
-- Apply after 027. Canonical products.id and product_id are signed INT,
-- matching existing MiShop catalog, SKU, cart, order and relation columns.
-- Preflight SHOW CREATE TABLE products: reject any divergent type rather than
-- changing existing host IDs or creating a permanently mismatched FK schema.
CREATE TABLE product_customization_configs (
  product_id INT NOT NULL PRIMARY KEY,
  revision INT UNSIGNED NOT NULL,
  published_revision INT UNSIGNED NULL,
  published_digest CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  published_preview JSON NULL,
  updated_by INT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT product_customization_product_fk FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT product_customization_revision CHECK (revision > 0),
  CONSTRAINT product_customization_publication CHECK (
    (published_revision IS NULL AND published_digest IS NULL) OR
    (published_revision > 0 AND published_revision <= revision AND published_digest IS NOT NULL)
  )
) ENGINE=InnoDB;
CREATE TABLE product_customization_designs (
  product_id INT NOT NULL,
  collection VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'custom_template',
  artwork_id INT UNSIGNED NOT NULL,
  position SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (product_id,artwork_id),
  UNIQUE KEY product_customization_order (product_id,position),
  CONSTRAINT product_customization_config_fk FOREIGN KEY (product_id) REFERENCES product_customization_configs(product_id) ON DELETE CASCADE,
  CONSTRAINT product_customization_artwork_fk FOREIGN KEY (collection,artwork_id) REFERENCES customization_records(collection,id) ON DELETE RESTRICT,
  CONSTRAINT product_customization_design_collection CHECK (collection = 'custom_template'),
  CONSTRAINT product_customization_position CHECK (position < 50)
) ENGINE=InnoDB;
