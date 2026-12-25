-- Optional audited bundled-plugin lifecycle. Review in an isolated database first.
-- Does not touch products, cart/order snapshots, existing permissions, or any assets.
CREATE TABLE plugin_registry (
  plugin_id VARCHAR(64) NOT NULL PRIMARY KEY,
  installed_version INT UNSIGNED NULL,
  state ENUM('uninstalled','installed_disabled','preview_enabled') NOT NULL DEFAULT 'uninstalled',
  revision INT UNSIGNED NOT NULL DEFAULT 0,
  updated_by INT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT plugin_registry_installation CHECK (
    (state = 'uninstalled' AND installed_version IS NULL) OR
    (state <> 'uninstalled' AND installed_version IS NOT NULL AND installed_version > 0)
  )
) ENGINE=InnoDB;
CREATE TABLE plugin_registry_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  plugin_id VARCHAR(64) NOT NULL,
  actor_user_id INT NOT NULL,
  action ENUM('install','enable_preview','disable','uninstall') NOT NULL,
  from_state ENUM('uninstalled','installed_disabled','preview_enabled') NOT NULL,
  to_state ENUM('uninstalled','installed_disabled','preview_enabled') NOT NULL,
  revision INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY plugin_registry_event_revision (plugin_id, revision)
) ENGINE=InnoDB;
INSERT INTO plugin_registry (plugin_id) VALUES ('shoppaas-pod');
