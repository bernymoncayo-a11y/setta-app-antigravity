-- Sales gets its own cost category, so SETTA can measure what it costs to win
-- a gym (CAC) and how many months of fees pay it back. SQLite cannot change a
-- CHECK, so the table is rebuilt with the same rows.

CREATE TABLE setta_costs_new (
  month TEXT NOT NULL CHECK (month GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  category TEXT NOT NULL CHECK (category IN ('nomina', 'ventas', 'infraestructura', 'herramientas', 'marketing', 'otros')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 0 AND 1000000000),
  updated_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (month, category)
);

INSERT INTO setta_costs_new (month, category, amount_cents, updated_by_user_id, updated_at)
SELECT month, category, amount_cents, updated_by_user_id, updated_at FROM setta_costs;

DROP TABLE setta_costs;

ALTER TABLE setta_costs_new RENAME TO setta_costs;
