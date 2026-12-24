ALTER TABLE users ADD COLUMN analytics_opt_in BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE customer_behavior_events (
 id SERIAL PRIMARY KEY, user_id INT NOT NULL, event_key VARCHAR(36) NOT NULL,
 event_type VARCHAR(24) NOT NULL, page VARCHAR(160), sku_id INT, quantity INT, duration_seconds INT,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE (user_id,event_key), INDEX behavior_user_time (user_id,created_at),
 INDEX behavior_retention (created_at), FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
