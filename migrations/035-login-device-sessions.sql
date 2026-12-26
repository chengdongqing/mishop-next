-- New login sessions only. Existing JWTs without a session ID continue to use
-- their existing account session version until the user signs in again.
CREATE TABLE auth_sessions (
  id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  user_id INT NOT NULL,
  session_version INT NOT NULL,
  login_method VARCHAR(20) NOT NULL,
  browser_family VARCHAR(24) NOT NULL,
  os_family VARCHAR(24) NOT NULL,
  login_at TIMESTAMP NOT NULL,
  last_activity_at TIMESTAMP NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  INDEX auth_sessions_expiry (expires_at),
  INDEX auth_sessions_user_version (user_id, session_version, expires_at),
  CONSTRAINT auth_sessions_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
