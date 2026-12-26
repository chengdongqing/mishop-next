-- Additive only. Existing accounts, grants, orders and settings are unchanged.
CREATE TABLE legal_documents (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kind VARCHAR(16) NOT NULL,
  locale VARCHAR(8) NOT NULL,
  markdown LONGTEXT NOT NULL,
  revision INT NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_by INT NULL,
  UNIQUE KEY legal_document_identity(kind,locale)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
