ALTER TABLE products ADD COLUMN import_source VARCHAR(256) NULL,
  ADD UNIQUE KEY products_import_source_unique (import_source);
