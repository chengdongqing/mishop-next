-- Optional host integration tables. No changes to business orders/cart rows.
-- Do not apply to a live database without reviewed deployment and backup.
CREATE TABLE pod_order_outbox (
  event_id CHAR(36) NOT NULL PRIMARY KEY,
  order_id INT NOT NULL,
  order_item_id INT NOT NULL,
  event_type VARCHAR(32) NOT NULL,
  customization_id CHAR(48) NOT NULL,
  design_revision CHAR(64) NOT NULL,
  selection_digest CHAR(64) NOT NULL,
  snapshot_digest CHAR(64) NOT NULL,
  host_snapshot_digest CHAR(64) NOT NULL,
  payload JSON NOT NULL,
  delivery_state ENUM('pending','leased','delivered','exhausted') NOT NULL DEFAULT 'pending',
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  lease_until DATETIME(3) NULL,
  production_state ENUM('queued','accepted','rendering','outputs_reported','failed') NOT NULL DEFAULT 'queued',
  sequence INT UNSIGNED NOT NULL DEFAULT 0,
  outputs JSON NULL,
  failure_code VARCHAR(40) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY pod_outbox_order_line_event (order_item_id,event_type),
  KEY pod_outbox_delivery (delivery_state,lease_until,created_at)
) ENGINE=InnoDB;
CREATE TABLE pod_order_callbacks (
  event_id CHAR(36) NOT NULL,
  sequence INT UNSIGNED NOT NULL,
  body_digest CHAR(64) NOT NULL,
  payload JSON NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY(event_id,sequence)
) ENGINE=InnoDB;
CREATE TABLE pod_order_event_nonces (
  nonce_hash CHAR(64) NOT NULL PRIMARY KEY,
  expires_at DATETIME(3) NOT NULL,
  KEY pod_event_nonce_expiry (expires_at)
) ENGINE=InnoDB;
