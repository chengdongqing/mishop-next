ALTER TABLE admin_readers ADD COLUMN can_manage_content BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE content_edit_events (
 id SERIAL PRIMARY KEY, actor_id INT NOT NULL, resource VARCHAR(30) NOT NULL, resource_id INT NOT NULL,
 before_data JSON, after_data JSON NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX content_resource (resource,resource_id,id)
) ENGINE=InnoDB;
