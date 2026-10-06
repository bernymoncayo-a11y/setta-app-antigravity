PRAGMA foreign_keys = ON;

-- Routines a coach builds from the exercise catalog (public/exercises.json)
-- and assigns to members of the same gym. The member runs them with the
-- regular workout editor; a routine stores the plan, never a member's sets.
CREATE TABLE gym_routines (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gym_id INTEGER NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (length(name) BETWEEN 1 AND 100),
  CHECK (length(notes) <= 500)
);

CREATE INDEX idx_gym_routines_gym ON gym_routines(gym_id, updated_at DESC);

-- Name and muscle group are copied from the catalog when the routine is saved.
CREATE TABLE gym_routine_exercises (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  routine_id INTEGER NOT NULL REFERENCES gym_routines(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  exercise_slug TEXT NOT NULL,
  exercise TEXT NOT NULL,
  muscle_group TEXT NOT NULL,
  sets INTEGER NOT NULL,
  reps INTEGER NOT NULL,
  rir REAL NOT NULL,
  UNIQUE(routine_id, position),
  CHECK (position BETWEEN 0 AND 19),
  CHECK (sets BETWEEN 1 AND 10),
  CHECK (reps BETWEEN 1 AND 50),
  CHECK (rir BETWEEN 0 AND 5)
);

CREATE TABLE gym_routine_assignments (
  routine_id INTEGER NOT NULL REFERENCES gym_routines(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (routine_id, user_id)
);

CREATE INDEX idx_gym_routine_assignments_user ON gym_routine_assignments(user_id, assigned_at DESC);
