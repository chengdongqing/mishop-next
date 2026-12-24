ALTER TABLE admin_readers ADD COLUMN can_manage_administrators BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE admin_permission_events (
 id SERIAL PRIMARY KEY, actor_id INT NOT NULL, target_id INT NOT NULL,
 reason VARCHAR(240) NOT NULL, before_data JSON, after_data JSON,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX admin_permission_target (target_id,id)
) ENGINE=InnoDB;
