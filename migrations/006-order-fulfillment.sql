ALTER TABLE admin_readers ADD COLUMN can_fulfill_orders BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE order_fulfillment_events (
  id SERIAL PRIMARY KEY,
  order_id INT NOT NULL,
  actor_id INT NOT NULL,
  previous_status VARCHAR(32) NOT NULL,
  next_status VARCHAR(32) NOT NULL,
  express_company VARCHAR(255),
  express_number VARCHAR(255),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX fulfillment_order (order_id, id)
) ENGINE=InnoDB;
