-- Money a gym records: what each member paid and the gym's monthly costs.
-- Only the gym's owner reads or writes either table (gymAccess with role owner).

CREATE TABLE gym_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gym_id INTEGER NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  paid_on TEXT NOT NULL CHECK (paid_on GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'),
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 1 AND 10000000),
  plan TEXT NOT NULL CHECK (plan IN ('mensual', 'trimestral', 'semestral', 'anual', 'otro')),
  months_covered INTEGER NOT NULL DEFAULT 1 CHECK (months_covered BETWEEN 1 AND 12),
  status TEXT NOT NULL DEFAULT 'pagado' CHECK (status IN ('pagado', 'pendiente')),
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_gym_payments_gym_date ON gym_payments (gym_id, paid_on);

CREATE TABLE gym_expenses (
  gym_id INTEGER NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  month TEXT NOT NULL CHECK (month GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
  category TEXT NOT NULL CHECK (category IN ('arriendo', 'nomina', 'servicios', 'mantenimiento', 'marketing', 'otros')),
  amount_cents INTEGER NOT NULL CHECK (amount_cents BETWEEN 0 AND 1000000000),
  updated_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (gym_id, month, category)
);
