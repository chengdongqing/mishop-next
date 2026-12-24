ALTER TABLE admin_readers ADD COLUMN can_publish BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE catalog_publication_events (
  id SERIAL PRIMARY KEY,
  actor_id INT NOT NULL,
  product_id INT NOT NULL,
  previous_enabled BOOLEAN NOT NULL,
  enabled BOOLEAN NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX publication_product (product_id, id)
) ENGINE=InnoDB;
