-- Study-block execution feedback (Neon, not app Supabase).
-- One row per (user, date, block). Drives carry-forward + end-of-day reflection.
CREATE TABLE IF NOT EXISTS framer_block_status (
  id SERIAL PRIMARY KEY,
  framedit_user_id TEXT NOT NULL,
  block_date TEXT NOT NULL,        -- YYYY-MM-DD (Asia/Dhaka)
  block_key TEXT NOT NULL,         -- stable id, e.g. "<courseCode>-<startISO>"
  course_code TEXT,
  course_name TEXT,
  topic TEXT,
  status TEXT NOT NULL,            -- 'done' | 'skipped' | 'too_hard'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT framer_block_status_user_date_block UNIQUE (framedit_user_id, block_date, block_key)
);

CREATE INDEX IF NOT EXISTS framer_block_status_user_date_idx
  ON framer_block_status (framedit_user_id, block_date);
