ALTER TABLE admin_readers ADD COLUMN can_edit_catalog BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE catalog_edit_events (
  id SERIAL PRIMARY KEY,
  actor_id INT NOT NULL,
  product_id INT NOT NULL,
  before_data JSON NOT NULL,
  after_data JSON NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX edit_product (product_id, id)
) ENGINE=InnoDB;
