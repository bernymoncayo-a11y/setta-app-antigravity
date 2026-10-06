-- Links to choose a new password. An account has one live link at a time: a
-- new request replaces it, and using it deletes it. Only the SHA-256 of the
-- token is stored, never the token itself.
CREATE TABLE password_resets (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- rate_limits names its rules in a CHECK, which SQLite cannot alter, so the
-- table is rebuilt with the recovery rules. Its rows are short-lived counters.
DROP TABLE rate_limits;

CREATE TABLE rate_limits (
  rule TEXT NOT NULL,
  subject TEXT NOT NULL,
  hits INTEGER NOT NULL DEFAULT 1,
  window_start TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (rule, subject),
  CHECK (rule IN ('login-email', 'login-ip', 'register-ip', 'invite-ip', 'join-user', 'forgot-email', 'forgot-ip', 'reset-ip')),
  CHECK (hits >= 1)
);

CREATE INDEX idx_rate_limits_window ON rate_limits(window_start);
