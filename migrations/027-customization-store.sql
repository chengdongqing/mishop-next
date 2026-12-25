-- MiShop native customization persistence: separate owned records and media
-- in the existing MySQL schema, no standalone POD database or sample orders.
-- Apply only via reviewed deployment / backup; application never creates tables.
CREATE TABLE customization_meta (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  next_id INT UNSIGNED NOT NULL,
  CONSTRAINT customization_meta_singleton CHECK (id = 1),
  CONSTRAINT customization_meta_next_id CHECK (next_id > 0)
) ENGINE=InnoDB;
INSERT INTO customization_meta(id,next_id) VALUES(1,1);

CREATE TABLE customization_records (
  collection VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id INT UNSIGNED NOT NULL,
  payload JSON NOT NULL,
  PRIMARY KEY(collection,id),
  CONSTRAINT customization_record_id CHECK (id > 0)
) ENGINE=InnoDB;

CREATE TABLE customization_media (
  media_key VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  mime VARCHAR(128) NOT NULL,
  bytes LONGBLOB NOT NULL
) ENGINE=InnoDB;
