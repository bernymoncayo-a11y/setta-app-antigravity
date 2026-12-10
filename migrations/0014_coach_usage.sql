-- SETTA Coach (AI chat in the member's profile): messages and tokens per user
-- and day. The daily cap reads it, and SETTA's costs can be measured from it.
-- The conversation itself is never stored here.
CREATE TABLE coach_usage (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  messages INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day),
  CHECK (messages >= 0)
);
