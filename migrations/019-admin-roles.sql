CREATE TABLE admin_roles (
 id SERIAL PRIMARY KEY, name VARCHAR(64) NOT NULL UNIQUE,
 grants_data JSON NOT NULL, revision INT NOT NULL DEFAULT 1
) ENGINE=InnoDB;
CREATE TABLE admin_role_members (
 id SERIAL PRIMARY KEY, user_id INT NOT NULL, role_id BIGINT UNSIGNED NOT NULL,
 UNIQUE(user_id,role_id), INDEX by_role(role_id,user_id),
 FOREIGN KEY (user_id) REFERENCES admin_readers(user_id) ON DELETE CASCADE,
 FOREIGN KEY (role_id) REFERENCES admin_roles(id) ON DELETE RESTRICT
) ENGINE=InnoDB;
CREATE TABLE admin_role_events (
 id SERIAL PRIMARY KEY, actor_id INT NOT NULL, role_id BIGINT UNSIGNED,
 target_id INT, before_data JSON, after_data JSON,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
