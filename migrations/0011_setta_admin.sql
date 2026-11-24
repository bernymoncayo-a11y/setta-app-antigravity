-- SETTA's own business: which gyms are clients, what each one pays SETTA
-- (a one-time license and a monthly maintenance fee), and SETTA's costs.
-- Only SETTA administrators (SETTA_ADMIN_EMAILS) read or write these tables.

CREATE TABLE setta_contracts (
  gym_id INTEGER PRIMARY KEY REFERENCES gyms(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('piloto', 'activo', 'cancelado')),
  declared_users INTEGER NOT NULL CHECK (declared_users BETWEEN 1 AND 1000000),
  license_cents INTEGER NOT NULL CHECK (license_cents BETWEEN 0 AND 100000000),
  monthly_fee_cents INTEGER NOT NULL CHECK (monthly_fee_cents BETWEEN 0 AND 10000000),
  city TEXT NOT NULL DEFAULT '',
  pilot_start TEXT CHECK (pilot_start IS NULL OR pilot_start GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  start_date TEXT CHECK (start_date IS NULL OR start_date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  end_date TEXT CHECK (end_date IS NULL OR end_date GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  updated_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE setta_charges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gym_id INTEGER NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  concept TEXT NOT NULL CHECK (concept IN ('licencia', 'fee')),
  period TEXT NOT NULL CHECK (period GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 1 AND 100000000),
  status TEXT NOT NULL DEFAULT 'pendiente' CHECK (status IN ('pagado', 'pendiente')),
  paid_on TEXT CHECK (paid_on IS NULL OR paid_on GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (gym_id, concept, period)
);

CREATE INDEX idx_setta_charges_period ON setta_charges (period);

CREATE TABLE setta_costs (
  month TEXT NOT NULL CHECK (month GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  category TEXT NOT NULL CHECK (category IN ('nomina', 'infraestructura', 'herramientas', 'marketing', 'otros')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 0 AND 1000000000),
  updated_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (month, category)
);
