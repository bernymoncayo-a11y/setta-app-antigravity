-- Unit a member reads and types weights in. The database keeps kilograms;
-- public/app.js converts on input and display (1 lb = 0.45359237 kg).
ALTER TABLE training_profiles ADD COLUMN weight_unit TEXT NOT NULL DEFAULT 'kg' CHECK (weight_unit IN ('kg', 'lb'));
