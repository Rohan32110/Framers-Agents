import {
  pgTable, text, jsonb, timestamp, boolean, numeric, serial
} from 'drizzle-orm/pg-core'

// ── Student data cache ─────────────────────────────────────────────────────────
// Mirrors the Framedit API response. Refreshed once per day at midnight by cron.
// All client reads go here first; only falls back to Framedit if cache is missing.
export const studentCache = pgTable('framer_student_cache', {
  id: text('id').primaryKey(),
  framEditUserId: text('framedit_user_id').notNull().unique(),
  contextJson: jsonb('context_json').notNull(),
  lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

// ── Per-user study settings ────────────────────────────────────────────────────
// Stores study hours, preferred study time, morning briefing preferences,
// manual exam date overrides, and Google OAuth tokens.
export const studySettings = pgTable('framer_study_settings', {
  id: text('id').primaryKey(),
  framEditUserId: text('framedit_user_id').notNull().unique(),
  studyHoursPerDay: numeric('study_hours_per_day', { precision: 4, scale: 2 }).notNull().default('1.0'),
  preferredStartTime: text('preferred_start_time').notNull().default('08:00'),
  morningBriefingTime: text('morning_briefing_time').notNull().default('08:00'),
  morningEmailEnabled: boolean('morning_email_enabled').notNull().default(false),
  morningEmailAddress: text('morning_email_address'),
  examDateOverrides: jsonb('exam_date_overrides').notNull().default([]),
  googleTokens: jsonb('google_tokens'),
  // Added: whether to auto-push today's study plan to Google Calendar daily at 6 AM.
  // Migration required: ALTER TABLE framer_study_settings ADD COLUMN calendar_auto_push_enabled boolean NOT NULL DEFAULT false;
  calendarAutoPushEnabled: boolean('calendar_auto_push_enabled').default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

// ── Automation log ─────────────────────────────────────────────────────────────
// Tracks every automated action: email sent, calendar event created, sync run.
export const automationLog = pgTable('framer_automation_log', {
  id: serial('id').primaryKey(),
  framEditUserId: text('framedit_user_id').notNull(),
  actionType: text('action_type').notNull(), // 'morning_email' | 'calendar_sync' | 'framedit_sync'
  payload: jsonb('payload'),
  status: text('status').notNull().default('pending'), // 'pending' | 'success' | 'error'
  errorMessage: text('error_message'),
  executedAt: timestamp('executed_at', { withTimezone: true }).notNull().defaultNow(),
})

// ── Types ──────────────────────────────────────────────────────────────────────
export type StudentCacheRow = typeof studentCache.$inferSelect
export type StudySettingsRow = typeof studySettings.$inferSelect
export type AutomationLogRow = typeof automationLog.$inferSelect
