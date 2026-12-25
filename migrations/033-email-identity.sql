-- Existing identities and numeric IDs remain unchanged. Existing email addresses require fresh verification.
ALTER TABLE users
  MODIFY phone VARCHAR(11) NULL,
  MODIFY email VARCHAR(254) NULL,
  MODIFY password VARCHAR(255) NULL,
  ADD COLUMN email_verified_at TIMESTAMP NULL;
CREATE TABLE oauth_accounts (
  provider VARCHAR(32) NOT NULL,
  provider_account_id VARCHAR(128) NOT NULL,
  user_id INT NOT NULL,
  UNIQUE KEY oauth_identity (provider, provider_account_id),
  UNIQUE KEY oauth_user_provider (user_id, provider),
  CONSTRAINT oauth_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
