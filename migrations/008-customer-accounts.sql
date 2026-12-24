ALTER TABLE users ADD COLUMN enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE admin_readers ADD COLUMN can_manage_customers BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE customer_status_events (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL,
  actor_id INT NOT NULL,
  enabled BOOLEAN NOT NULL,
  reason VARCHAR(240) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX customer_status_user (user_id,id)
) ENGINE=InnoDB;
CREATE TABLE customer_login_events (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL,
  method VARCHAR(20) NOT NULL,
  source_ip VARCHAR(45),
  ip_source VARCHAR(40),
  timezone VARCHAR(80),
  user_agent VARCHAR(500),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX customer_login_user (user_id,id)
) ENGINE=InnoDB;
