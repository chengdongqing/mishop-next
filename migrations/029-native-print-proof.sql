-- Same-host native print proof: additive record of verified MOCK production
-- outputs. Applying does not schedule production, mutate orders, or claim payment.
CREATE TABLE native_print_jobs (
  event_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  order_item_id BIGINT UNSIGNED NOT NULL,
  snapshot_digest CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  line_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  status ENUM('accepted','rendering','outputs_reported','failed') NOT NULL,
  plan JSON NULL,
  proof JSON NULL,
  failure_code VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY native_print_once (order_id,order_item_id)
) ENGINE=InnoDB;
CREATE TABLE native_print_outputs (
  event_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  print_area_id INT UNSIGNED NOT NULL,
  artwork_id INT UNSIGNED NOT NULL,
  template_id INT UNSIGNED NOT NULL,
  sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  width_px INT UNSIGNED NOT NULL,
  height_px INT UNSIGNED NOT NULL,
  dpi SMALLINT UNSIGNED NOT NULL,
  mime VARCHAR(32) NOT NULL,
  bytes LONGBLOB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(event_id,print_area_id),
  CONSTRAINT native_print_output_job_fk FOREIGN KEY(event_id) REFERENCES native_print_jobs(event_id) ON DELETE RESTRICT
) ENGINE=InnoDB;
