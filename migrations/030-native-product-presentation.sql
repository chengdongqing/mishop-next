-- Native product customization presentation: versioned draft & publication
-- under same host product revision and permission transaction. No commerce duplication.
CREATE TABLE product_customization_presentation (
  product_id INT NOT NULL PRIMARY KEY,
  draft JSON NOT NULL,
  published JSON NULL,
  published_mockup_assets JSON NULL,
  published_revision INT UNSIGNED NULL,
  CONSTRAINT customization_presentation_revision CHECK ((published IS NULL AND published_revision IS NULL) OR (published IS NOT NULL AND published_revision > 0)),
  CONSTRAINT customization_presentation_config_fk FOREIGN KEY (product_id) REFERENCES product_customization_configs(product_id) ON DELETE CASCADE
) ENGINE=InnoDB;
