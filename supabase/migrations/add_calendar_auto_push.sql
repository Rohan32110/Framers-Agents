-- ============================================================
-- Run this in your NEON SQL console (not Supabase)
-- Go to: https://console.neon.tech → your project → SQL Editor
-- ============================================================

-- 1. Student data cache
CREATE TABLE IF NOT EXISTS framer_student_cache (
  id TEXT PRIMARY KEY,
  framedit_user_id TEXT NOT NULL UNIQUE,
  context_json JSONB NOT NULL,
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Per-user study settings
CREATE TABLE IF NOT EXISTS framer_study_settings (
  id TEXT PRIMARY KEY,
  framedit_user_id TEXT NOT NULL UNIQUE,
  study_hours_per_day NUMERIC(4,2) NOT NULL DEFAULT 1.0,
  preferred_start_time TEXT NOT NULL DEFAULT '09:00',
  morning_briefing_time TEXT NOT NULL DEFAULT '09:00',
  morning_email_enabled BOOLEAN NOT NULL DEFAULT false,
  morning_email_address TEXT,
  exam_date_overrides JSONB NOT NULL DEFAULT '[]',
  google_tokens JSONB,
  calendar_auto_push_enabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Automation log
CREATE TABLE IF NOT EXISTS framer_automation_log (
  id SERIAL PRIMARY KEY,
  framedit_user_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  payload JSONB,
  status TEXT NOT NULL DEFAULT 'pending',
  error_message TEXT,
  executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- If tables already exist but missing calendar_auto_push_enabled column:
ALTER TABLE framer_study_settings
  ADD COLUMN IF NOT EXISTS calendar_auto_push_enabled BOOLEAN NOT NULL DEFAULT false;
