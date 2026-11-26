-- Market potential (m) of the Bass diffusion model, one per forecast scenario.
-- SETTA's own data cannot pin m down yet, so each scenario takes a size from
-- the commercial funnel (gyms in pilot, with a demo, contacted) and says where
-- it comes from.

CREATE TABLE setta_market (
  scenario TEXT PRIMARY KEY CHECK (scenario IN ('conservador', 'base', 'optimista')),
  gyms INTEGER NOT NULL CHECK (gyms BETWEEN 1 AND 100000),
  basis TEXT NOT NULL DEFAULT '' CHECK (length(basis) <= 160),
  updated_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
