-- Consumed digests remain replay evidence until the tracked session is removed.
CREATE TABLE mobile_refresh_tokens (
  digest varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  session_id varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  consumed_at timestamp NULL DEFAULT NULL,
  KEY mobile_refresh_session (session_id),
  CONSTRAINT mobile_refresh_session_fk FOREIGN KEY (session_id)
    REFERENCES auth_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB;
