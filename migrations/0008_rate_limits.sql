-- Attempts counted per rule and subject in a fixed time window, so sign-in,
-- sign-up and gym invite codes can answer 429 before they can be guessed.
-- subject is a SHA-256 of the email, IP or user id, never the value itself.
CREATE TABLE rate_limits (
  rule TEXT NOT NULL,
  subject TEXT NOT NULL,
  hits INTEGER NOT NULL DEFAULT 1,
  window_start TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (rule, subject),
  CHECK (rule IN ('login-email', 'login-ip', 'register-ip', 'invite-ip', 'join-user')),
  CHECK (hits >= 1)
);

CREATE INDEX idx_rate_limits_window ON rate_limits(window_start);
