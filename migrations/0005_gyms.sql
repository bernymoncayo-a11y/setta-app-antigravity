PRAGMA foreign_keys = ON;

-- A gym groups accounts under one brand. Members join with the invite code
-- (link ?gym=CODE or a QR at the front desk). The owner and the coaches see
-- aggregated training data of the gym's members; a member never sees another
-- member. Every cross-account read goes through gymAccess() in src/worker.js.
CREATE TABLE gyms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  invite_code TEXT NOT NULL UNIQUE,
  brand_color TEXT NOT NULL DEFAULT '#ff9d2e',
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (length(name) BETWEEN 2 AND 60),
  CHECK (length(slug) BETWEEN 2 AND 70),
  CHECK (length(invite_code) = 8),
  CHECK (brand_color GLOB '#[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]')
);

CREATE TABLE gym_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gym_id INTEGER NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  status TEXT NOT NULL DEFAULT 'active',
  joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(gym_id, user_id),
  CHECK (role IN ('owner', 'coach', 'member')),
  CHECK (status IN ('active', 'left'))
);

CREATE INDEX idx_gym_members_user ON gym_members(user_id, status);
CREATE INDEX idx_gym_members_gym ON gym_members(gym_id, status, role);
