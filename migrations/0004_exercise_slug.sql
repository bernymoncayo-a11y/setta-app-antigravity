PRAGMA foreign_keys = ON;

-- Links a set to an entry of the exercise catalog (public/exercises.json).
-- NULL means the name is not in the catalog or the set predates it; the Worker
-- then matches by name when it reads the set.
ALTER TABLE workout_sets ADD COLUMN exercise_slug TEXT;

CREATE INDEX idx_workout_sets_exercise_slug ON workout_sets(exercise_slug);
