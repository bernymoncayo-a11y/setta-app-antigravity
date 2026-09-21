PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  password_hash TEXT,
  password_salt TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE auth_identities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  external_subject TEXT NOT NULL,
  external_email TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(provider, external_subject)
);

CREATE TABLE sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expiry ON sessions(expires_at);

CREATE TABLE training_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  age INTEGER NOT NULL,
  weight_kg REAL NOT NULL,
  height_cm REAL NOT NULL,
  has_trained_before INTEGER NOT NULL DEFAULT 0,
  training_months INTEGER NOT NULL DEFAULT 0,
  rir_familiarity TEXT NOT NULL DEFAULT 'new',
  primary_goal TEXT NOT NULL DEFAULT 'hypertrophy',
  days_per_week INTEGER NOT NULL DEFAULT 3,
  session_minutes INTEGER NOT NULL DEFAULT 60,
  equipment TEXT NOT NULL DEFAULT 'commercial_gym',
  sleep_hours REAL NOT NULL DEFAULT 7,
  has_limitations INTEGER NOT NULL DEFAULT 0,
  limitations_note TEXT NOT NULL DEFAULT '',
  navigation_tutorial_completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (age BETWEEN 13 AND 90),
  CHECK (weight_kg BETWEEN 25 AND 350),
  CHECK (height_cm BETWEEN 100 AND 250),
  CHECK (training_months BETWEEN 0 AND 720),
  CHECK (days_per_week BETWEEN 1 AND 7),
  CHECK (session_minutes BETWEEN 15 AND 240),
  CHECK (sleep_hours BETWEEN 3 AND 14),
  CHECK (rir_familiarity IN ('new', 'basic', 'confident')),
  CHECK (primary_goal IN ('strength', 'hypertrophy', 'recomposition', 'general')),
  CHECK (equipment IN ('commercial_gym', 'home_gym', 'bodyweight'))
);

CREATE TABLE workouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  workout_date TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  save_token TEXT,
  energy_level INTEGER,
  recovery_level INTEGER,
  issue_type TEXT,
  issue_area TEXT,
  issue_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, save_token),
  CHECK (duration_minutes > 0),
  CHECK (energy_level IS NULL OR energy_level BETWEEN 1 AND 5),
  CHECK (recovery_level IS NULL OR recovery_level BETWEEN 1 AND 5),
  CHECK (issue_type IS NULL OR issue_type IN ('none', 'soreness', 'discomfort'))
);

CREATE INDEX idx_workouts_user_date ON workouts(user_id, workout_date DESC, id DESC);

CREATE TABLE workout_sets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workout_id INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  exercise TEXT NOT NULL,
  muscle_group TEXT NOT NULL,
  set_order INTEGER NOT NULL,
  weight REAL NOT NULL,
  reps INTEGER NOT NULL,
  rir REAL NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (weight >= 0),
  CHECK (reps >= 1),
  CHECK (rir BETWEEN 0 AND 5)
);

CREATE INDEX idx_workout_sets_workout ON workout_sets(workout_id, set_order);

CREATE TABLE migration_identity_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sites_account_subject TEXT NOT NULL UNIQUE,
  target_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  linked_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  migration_note TEXT
);

