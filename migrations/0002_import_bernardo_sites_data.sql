PRAGMA foreign_keys = ON;

-- Link Bernardo's original Sites identity to his existing production account.
-- The NOT NULL constraint intentionally stops the migration if the target
-- account has not been created, preventing data from being assigned elsewhere.
INSERT INTO migration_identity_links (
  sites_account_subject,
  target_user_id,
  migration_note
) VALUES (
  'zMPPbg2m41VjVQzZS1GiKkkTMQS2VTkdJMDyXDJPMWZnEuyUyuffsw',
  (
    SELECT id
    FROM users
    WHERE lower(email) = 'berny.moncayo@gmail.com'
       OR lower(display_name) = 'bernardo lupera'
    ORDER BY CASE WHEN lower(email) = 'berny.moncayo@gmail.com' THEN 0 ELSE 1 END
    LIMIT 1
  ),
  'Imported from the SETTA Sites demo on 2026-09-22.'
)
ON CONFLICT(sites_account_subject) DO UPDATE SET
  target_user_id = excluded.target_user_id,
  linked_at = CURRENT_TIMESTAMP,
  migration_note = excluded.migration_note;

-- Profile from the demo. The source stored birth year, so age is represented
-- as 21 for 2026 while every other field is copied directly.
INSERT INTO training_profiles (
  user_id,
  age,
  weight_kg,
  height_cm,
  has_trained_before,
  training_months,
  rir_familiarity,
  primary_goal,
  days_per_week,
  session_minutes,
  equipment,
  sleep_hours,
  has_limitations,
  limitations_note,
  navigation_tutorial_completed_at,
  created_at,
  updated_at
) VALUES (
  (SELECT target_user_id FROM migration_identity_links WHERE sites_account_subject = 'zMPPbg2m41VjVQzZS1GiKkkTMQS2VTkdJMDyXDJPMWZnEuyUyuffsw'),
  21,
  88,
  180,
  1,
  48,
  'basic',
  'recomposition',
  4,
  90,
  'commercial_gym',
  7,
  1,
  'Tengo muchas molestias en cuanto al hombro izquierdo últimamente.',
  '2026-09-20 00:58:14',
  '2026-09-16 22:25:34',
  '2026-09-20 00:58:14'
)
ON CONFLICT(user_id) DO UPDATE SET
  age = excluded.age,
  weight_kg = excluded.weight_kg,
  height_cm = excluded.height_cm,
  has_trained_before = excluded.has_trained_before,
  training_months = excluded.training_months,
  rir_familiarity = excluded.rir_familiarity,
  primary_goal = excluded.primary_goal,
  days_per_week = excluded.days_per_week,
  session_minutes = excluded.session_minutes,
  equipment = excluded.equipment,
  sleep_hours = excluded.sleep_hours,
  has_limitations = excluded.has_limitations,
  limitations_note = excluded.limitations_note,
  navigation_tutorial_completed_at = excluded.navigation_tutorial_completed_at,
  updated_at = excluded.updated_at;

-- The demo saved Chest day as four partial rows. Production restores it as
-- the single nine-set session Bernardo originally entered.
INSERT INTO workouts (
  user_id, name, workout_date, duration_minutes, notes, save_token, created_at, updated_at
)
SELECT
  target_user_id,
  'Chest day',
  '2026-09-16',
  90,
  'Flat press: El respaldo en 90•g y los hombros recogidos y haciendo presión en el pecho medio.' || char(10) ||
    'Pec Dec: Seat en 5, hombros locked y sacar el pecho',
  'sites-import-bernardo-chest-2026-09-16-v1',
  '2026-09-16 18:50:43',
  '2026-09-16 19:07:14'
FROM migration_identity_links
WHERE sites_account_subject = 'zMPPbg2m41VjVQzZS1GiKkkTMQS2VTkdJMDyXDJPMWZnEuyUyuffsw'
ON CONFLICT(user_id, save_token) DO UPDATE SET
  name = excluded.name,
  workout_date = excluded.workout_date,
  duration_minutes = excluded.duration_minutes,
  notes = excluded.notes,
  updated_at = excluded.updated_at;

INSERT INTO workouts (
  user_id, name, workout_date, duration_minutes, notes, save_token, created_at, updated_at
)
SELECT
  target_user_id,
  'Back day',
  '2026-09-21',
  90,
  'Barra plana',
  'sites-import-bernardo-back-2026-09-21-v1',
  '2026-09-21 17:07:19',
  '2026-09-21 17:07:19'
FROM migration_identity_links
WHERE sites_account_subject = 'zMPPbg2m41VjVQzZS1GiKkkTMQS2VTkdJMDyXDJPMWZnEuyUyuffsw'
ON CONFLICT(user_id, save_token) DO UPDATE SET
  name = excluded.name,
  workout_date = excluded.workout_date,
  duration_minutes = excluded.duration_minutes,
  notes = excluded.notes,
  updated_at = excluded.updated_at;

INSERT INTO workouts (
  user_id, name, workout_date, duration_minutes, notes, save_token, created_at, updated_at
)
SELECT
  target_user_id,
  'Leg Day',
  '2026-09-22',
  90,
  'En las hiperextensiones, la primera y la ultima serie las hice sin peso.',
  'sites-import-bernardo-legs-2026-09-22-v1',
  '2026-09-22 17:15:07',
  '2026-09-22 17:15:07'
FROM migration_identity_links
WHERE sites_account_subject = 'zMPPbg2m41VjVQzZS1GiKkkTMQS2VTkdJMDyXDJPMWZnEuyUyuffsw'
ON CONFLICT(user_id, save_token) DO UPDATE SET
  name = excluded.name,
  workout_date = excluded.workout_date,
  duration_minutes = excluded.duration_minutes,
  notes = excluded.notes,
  updated_at = excluded.updated_at;

-- Keep this migration idempotent if it is replayed during recovery.
DELETE FROM workout_sets
WHERE workout_id IN (
  SELECT id
  FROM workouts
  WHERE user_id = (SELECT target_user_id FROM migration_identity_links WHERE sites_account_subject = 'zMPPbg2m41VjVQzZS1GiKkkTMQS2VTkdJMDyXDJPMWZnEuyUyuffsw')
    AND save_token IN (
      'sites-import-bernardo-chest-2026-09-16-v1',
      'sites-import-bernardo-back-2026-09-21-v1',
      'sites-import-bernardo-legs-2026-09-22-v1'
    )
);

INSERT INTO workout_sets (workout_id, exercise, muscle_group, set_order, weight, reps, rir)
VALUES
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-chest-2026-09-16-v1'), 'Flat press en máquina', 'Pecho', 1, 140, 8, 3),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-chest-2026-09-16-v1'), 'Flat press en máquina', 'Pecho', 2, 140, 6, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-chest-2026-09-16-v1'), 'Pec Dec', 'Pecho', 3, 79, 10, 3),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-chest-2026-09-16-v1'), 'Pec Dec', 'Pecho', 4, 79, 6, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-chest-2026-09-16-v1'), 'Aperturas en polea', 'Pecho', 5, 32, 5, 0),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-chest-2026-09-16-v1'), 'Aperturas en polea', 'Pecho', 6, 17, 10, 3),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-chest-2026-09-16-v1'), 'Aperturas en polea', 'Pecho', 7, 17, 12, 2),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-chest-2026-09-16-v1'), 'Elevaciones laterales', 'Hombros', 8, 20, 15, 3),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-chest-2026-09-16-v1'), 'Elevaciones laterales', 'Hombros', 9, 20, 12, 1);

INSERT INTO workout_sets (workout_id, exercise, muscle_group, set_order, weight, reps, rir)
VALUES
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Pull down neutro', 'Espalda', 1, 79, 8, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Pull down neutro', 'Espalda', 2, 59, 10, 2),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Pull down neutro', 'Espalda', 3, 89, 9, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Pull down mid wide', 'Espalda', 4, 52, 10, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Pull down mid wide', 'Espalda', 5, 52, 12, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Pull down mid wide', 'Espalda', 6, 52, 9, 0),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Seated row', 'Espalda', 7, 120, 10, 2),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Seated row', 'Espalda', 8, 120, 8, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Seated row', 'Espalda', 9, 120, 8, 0),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Reno unilateral DB', 'Espalda', 10, 24, 12, 2),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Reno unilateral DB', 'Espalda', 11, 24, 12, 2),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Reno unilateral DB', 'Espalda', 12, 24, 8, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Reno unilateral DB', 'Espalda', 13, 24, 8, 0),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Tríceps en polea', 'Tríceps', 14, 52, 12, 2),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Tríceps en polea', 'Tríceps', 15, 52, 8, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-back-2026-09-21-v1'), 'Tríceps en polea', 'Tríceps', 16, 47, 6, 0);

INSERT INTO workout_sets (workout_id, exercise, muscle_group, set_order, weight, reps, rir)
VALUES
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Calves en smith', 'Piernas', 1, 20, 12, 3),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Calves en smith', 'Piernas', 2, 40, 12, 2),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Calves en smith', 'Piernas', 3, 50, 12, 0.5),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Seated leg curl', 'Piernas', 4, 120, 12, 2),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Seated leg curl', 'Piernas', 5, 100, 10, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Seated leg curl', 'Piernas', 6, 100, 8, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Seated leg curl', 'Piernas', 7, 100, 6, 0),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Hacka squad', 'Piernas', 8, 40, 12, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Hacka squad', 'Piernas', 9, 50, 10, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Hacka squad', 'Piernas', 10, 60, 8, 0),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Leg extension', 'Piernas', 11, 120, 15, 3),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Leg extension', 'Piernas', 12, 100, 12, 2),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Leg extension', 'Piernas', 13, 100, 10, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Leg extension', 'Piernas', 14, 100, 8, 0),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Hyperextensions glute focused', 'Piernas', 15, 0, 20, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Hyperextensions glute focused', 'Piernas', 16, 20, 18, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Hyperextensions glute focused', 'Piernas', 17, 20, 15, 1),
  ((SELECT id FROM workouts WHERE save_token = 'sites-import-bernardo-legs-2026-09-22-v1'), 'Hyperextensions glute focused', 'Piernas', 18, 0, 20, 0);
