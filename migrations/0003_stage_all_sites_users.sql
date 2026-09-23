PRAGMA foreign_keys = ON;

-- Signed snapshots from the Sites demo are stored here only after the owner
-- starts a transfer from their authenticated ChatGPT session. Personal data
-- never lives in the source repository or migration history.
CREATE TABLE site_import_claims (
  claim_id TEXT PRIMARY KEY,
  sites_account_subject TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  claimed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  claimed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_site_import_claims_subject
  ON site_import_claims(sites_account_subject, created_at DESC);

CREATE INDEX idx_site_import_claims_expiry
  ON site_import_claims(expires_at);
