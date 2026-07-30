/**
 * Agent ACTIONS — the write-tools that give the agent "hands".
 *
 * Read-tools (in app/api/agent/chat/route.ts) let the agent inspect state.
 * These let it CHANGE state: save memory, mark syllabus progress, push events
 * to Google Calendar, correct exam dates, and send push notifications.
 *
 * Every action is recorded to framer_automation_log so the agent's autonomy is
 * observable and auditable. Actions are designed to be called from:
 *   - the interactive chat loop (an authenticated user is present), and
 *   - autonomous crons (the watchdog), which pass the user id explicitly.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { db } from '@/lib/db'
import { studySettings, automationLog } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import {
  ensureGoogleAccessToken,
  createCalendarEvent,
  type GoogleTokens,
} from '@/lib/google-calendar'
import { webpush } from '@/lib/web-push'
import type { ExamOverride } from '@/lib/agent/merge-context'
import { sendBriefingEmail } from '@/lib/agent/email-briefing'

const TZ_OFFSET = '+06:00' // Asia/Dhaka

/** The JSON-schema tool definitions for the agent's write-tools (Groq/OpenAI shape). */
export const actionTools = [
  {
    type: 'function' as const,
    function: {
      name: 'save_memory',
      description:
        'Persist a weak topic, confusion or study preference. Do not ask permission.',
      parameters: {
        type: 'object',
        properties: {
          weakTopics: {
            type: 'array',
            items: { type: 'string' },
            description: 'Topics they struggle with',
          },
          confusion: { type: 'string', description: 'What confused them' },
          preference: { type: 'object', description: 'e.g. {"prefersMorning":true}' },
        },
        required: [],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'mark_topic_complete',
      description: 'Mark a syllabus subtopic complete/incomplete.',
      parameters: {
        type: 'object',
        properties: {
          courseName: { type: 'string', description: 'Course name' },
          topicTitle: { type: 'string', description: 'Subtopic title' },
          completed: { type: 'boolean', description: 'Default true' },
        },
        required: ['courseName', 'topicTitle'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'add_to_calendar',
      description: 'Create ONE Google Calendar event. Times are Asia/Dhaka local.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'e.g. "Study: Computer Networks"' },
          description: { type: 'string', description: 'Optional focus topics' },
          startDateTime: { type: 'string', description: 'ISO local, "2026-06-26T09:00:00"' },
          endDateTime: { type: 'string', description: 'ISO local, "2026-06-26T10:30:00"' },
        },
        required: ['title', 'startDateTime', 'endDateTime'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'set_exam_date',
      description: 'Record/correct an exam or CT date. Becomes authoritative.',
      parameters: {
        type: 'object',
        properties: {
          courseCode: { type: 'string', description: 'e.g. "CSE-3521"' },
          date: { type: 'string', description: 'YYYY-MM-DD' },
        },
        required: ['courseCode', 'date'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'send_reminder',
      description: 'Send a push notification now. Use sparingly.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Title' },
          body: { type: 'string', description: 'Body text' },
        },
        required: ['title', 'body'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'add_plan_to_calendar',
      description:
        'Add a whole study plan to Google Calendar. ONLY after the student saw the plan and confirmed. Use the exact blocks shown.',
      parameters: {
        type: 'object',
        properties: {
          blocks: {
            type: 'array',
            description: 'Blocks to create, in order',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string', description: 'e.g. "Study: Computer Networks"' },
                description: { type: 'string', description: 'Optional focus topics' },
                startDateTime: { type: 'string', description: 'ISO local, "2026-06-26T09:00:00"' },
                endDateTime: { type: 'string', description: 'ISO local, "2026-06-26T10:30:00"' },
              },
              required: ['title', 'startDateTime', 'endDateTime'],
            },
          },
        },
        required: ['blocks'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'send_email',
      description:
        'Email the study briefing to their configured address. Call when they ask to email their schedule, routine or plan.',
      parameters: {
        type: 'object',
        properties: {
          dayOffset: { type: 'number', description: '0 today (default), 1 tomorrow' },
        },
        required: [],
      },
    },
  },
]

export interface ActionArgs {
  weakTopics?: string[]
  confusion?: string
  preference?: Record<string, unknown>
  courseName?: string
  topicTitle?: string
  completed?: boolean
  title?: string
  description?: string
  startDateTime?: string
  endDateTime?: string
  courseCode?: string
  date?: string
  body?: string
  /** add_plan_to_calendar */
  blocks?: {
    title?: string
    description?: string
    startDateTime?: string
    endDateTime?: string
  }[]
  /** send_email */
  to?: string
  dayOffset?: number
}

/** Course shape the actions need — kept loose to work with both context shapes. */
interface ActionCourse {
  id?: string
  name?: string
  code?: string
  topics?: { id: string; title: string; completed?: boolean }[]
}

export interface ActionContext {
  /** Authenticated Supabase user id (== framEditUserId throughout this app). */
  userId: string
  /** Supabase client scoped to the user (memory, progress, push subscription). */
  supabase: SupabaseClient
  /** The courses the agent can see, used to resolve names → ids. */
  courses: ActionCourse[]
}

/** Log an agent action to the audit trail. Never throws. */
async function logAction(
  userId: string,
  actionType: string,
  payload: unknown,
  status: 'success' | 'error',
  errorMessage?: string
): Promise<void> {
  await db
    .insert(automationLog)
    .values({
      framEditUserId: userId,
      actionType,
      payload: payload as object,
      status,
      errorMessage,
    })
    .catch(() => {
      /* logging must never break an action */
    })
}

function findCourse(courses: ActionCourse[], needle: string | undefined): ActionCourse | undefined {
  if (!needle) return undefined
  const n = needle.toLowerCase()
  return (
    courses.find((c) => c.name?.toLowerCase().includes(n) || c.code?.toLowerCase() === n) ??
    courses.find((c) => c.code?.toLowerCase().includes(n))
  )
}

// ── Individual actions ───────────────────────────────────────────────────────

async function saveMemory(args: ActionArgs, ctx: ActionContext): Promise<unknown> {
  const { data: existing } = await ctx.supabase
    .from('agent_memory')
    .select('*')
    .eq('user_id', ctx.userId)
    .single()

  const weak = Array.from(
    new Set([...(existing?.weak_topics ?? []), ...(args.weakTopics ?? [])])
  )
  const pastConfusions: { confusion: string; timestamp: string }[] = existing?.past_confusions ?? []
  if (args.confusion) {
    pastConfusions.push({ confusion: args.confusion, timestamp: new Date().toISOString() })
  }
  const studyPreferences = { ...(existing?.study_preferences ?? {}), ...(args.preference ?? {}) }

  const { error } = await ctx.supabase.from('agent_memory').upsert(
    {
      user_id: ctx.userId,
      weak_topics: weak,
      past_confusions: pastConfusions,
      study_preferences: studyPreferences,
      // total_sessions is incremented once per chat session in the chat route,
      // not here — save_memory may be called multiple times per session.
      total_sessions: existing?.total_sessions ?? 0,
      last_active: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  )

  if (error) throw new Error(error.message)
  return { saved: true, weakTopics: weak, confusionsLogged: pastConfusions.length }
}

async function markTopicComplete(args: ActionArgs, ctx: ActionContext): Promise<unknown> {
  const course = findCourse(ctx.courses, args.courseName)
  if (!course) return { error: `Course "${args.courseName}" not found` }

  const needle = (args.topicTitle ?? '').toLowerCase()
  const topic = (course.topics ?? []).find((t) => t.title.toLowerCase().includes(needle))
  if (!topic) return { error: `Topic "${args.topicTitle}" not found in ${course.name}` }

  const completed = args.completed ?? true

  // user_progress is keyed by syllabus_id; completed_topics is an array of topic ids.
  const { data: existing } = await ctx.supabase
    .from('user_progress')
    .select('*')
    .eq('user_id', ctx.userId)
    .eq('syllabus_id', topic.id)
    .single()

  const currentList: string[] = existing?.completed_topics ?? []
  const nextList = completed
    ? Array.from(new Set([...currentList, topic.id]))
    : currentList.filter((id) => id !== topic.id)

  const { error } = await ctx.supabase.from('user_progress').upsert(
    {
      user_id: ctx.userId,
      syllabus_id: topic.id,
      completed_topics: nextList,
    },
    { onConflict: 'user_id,syllabus_id' }
  )

  if (error) throw new Error(error.message)
  return { updated: true, course: course.name, topic: topic.title, completed }
}

/** Strip any timezone suffix the LLM may have included, before appending ours. */
const stripTz = (dt: string) => dt.replace(/([+-]\d{2}:\d{2}|Z)$/, '')

/**
 * Resolve a usable Google access token for this user, refreshing and persisting
 * it when needed. Returns an `error` string instead of throwing so callers can
 * report the real reason to the student.
 */
async function resolveGoogleAccessToken(
  ctx: ActionContext
): Promise<{ accessToken: string } | { error: string }> {
  const rows = await db
    .select({ googleTokens: studySettings.googleTokens })
    .from(studySettings)
    .where(eq(studySettings.framEditUserId, ctx.userId))
    .limit(1)

  const tokens = (rows[0]?.googleTokens ?? null) as GoogleTokens | null
  if (!tokens || (!tokens.access_token && !tokens.refresh_token)) {
    return { error: 'Google Calendar not connected. Ask the student to connect it in settings.' }
  }

  const { accessToken, refreshed, expiresAt } = await ensureGoogleAccessToken(tokens)
  if (refreshed) {
    await db
      .update(studySettings)
      .set({
        googleTokens: { ...tokens, access_token: accessToken, expires_at: expiresAt },
        updatedAt: new Date(),
      })
      .where(eq(studySettings.framEditUserId, ctx.userId))
  }

  return { accessToken }
}

async function addToCalendar(args: ActionArgs, ctx: ActionContext): Promise<unknown> {
  if (!args.startDateTime || !args.endDateTime || !args.title) {
    return { error: 'title, startDateTime and endDateTime are required' }
  }

  const auth = await resolveGoogleAccessToken(ctx)
  if ('error' in auth) return auth

  const created = await createCalendarEvent(auth.accessToken, {
    summary: args.title,
    description: args.description ?? 'Scheduled by Framer Agent.',
    startDateTime: `${stripTz(args.startDateTime)}${TZ_OFFSET}`,
    endDateTime: `${stripTz(args.endDateTime)}${TZ_OFFSET}`,
    colorId: '9',
  })

  return { created: true, eventId: created.id, title: args.title, start: args.startDateTime }
}

/**
 * Push a whole study plan in one call. Reports per-block outcomes so the agent
 * can tell the student exactly what landed — partial success is common when a
 * token expires mid-run, and silently claiming "done" would be a lie.
 */
async function addPlanToCalendar(args: ActionArgs, ctx: ActionContext): Promise<unknown> {
  const blocks = args.blocks ?? []
  if (blocks.length === 0) return { error: 'blocks is required and must not be empty' }

  const auth = await resolveGoogleAccessToken(ctx)
  if ('error' in auth) return auth

  const added: { title: string; start: string; eventId?: string }[] = []
  const errors: { title: string; reason: string }[] = []

  for (const b of blocks) {
    if (!b?.title || !b?.startDateTime || !b?.endDateTime) {
      errors.push({ title: b?.title ?? '(untitled)', reason: 'missing title/start/end' })
      continue
    }
    try {
      const created = await createCalendarEvent(auth.accessToken, {
        summary: b.title,
        description: b.description ?? 'Scheduled by Framer Agent.',
        startDateTime: `${stripTz(b.startDateTime)}${TZ_OFFSET}`,
        endDateTime: `${stripTz(b.endDateTime)}${TZ_OFFSET}`,
        colorId: '9',
      })
      added.push({ title: b.title, start: b.startDateTime, eventId: created.id })
    } catch (e) {
      errors.push({ title: b.title, reason: e instanceof Error ? e.message : String(e) })
    }
  }

  return { added: added.length, failed: errors.length, events: added, errors }
}

async function sendEmailBriefing(args: ActionArgs, ctx: ActionContext): Promise<unknown> {
  // Never let the MODEL choose the recipient. It can see the student's account
  // email in its context and will pass that as `to`, silently overriding the
  // briefing address configured in Settings. The configured address is the
  // user's explicit choice, so it always wins.
  const result = await sendBriefingEmail({
    userId: ctx.userId,
    dayOffset: args.dayOffset,
    actionType: 'agent_email_briefing',
  })
  return result.ok
    ? { sent: true, to: result.to, blockCount: result.blockCount, subject: result.subject }
    : { error: result.error }
}

async function setExamDate(args: ActionArgs, ctx: ActionContext): Promise<unknown> {
  if (!args.courseCode || !args.date) return { error: 'courseCode and date are required' }

  const rows = await db
    .select({ examDateOverrides: studySettings.examDateOverrides })
    .from(studySettings)
    .where(eq(studySettings.framEditUserId, ctx.userId))
    .limit(1)

  const current = (rows[0]?.examDateOverrides ?? []) as ExamOverride[]
  const code = args.courseCode.toLowerCase()
  const next: ExamOverride[] = [
    ...current.filter((o) => o.courseCode.toLowerCase() !== code),
    { courseCode: args.courseCode, date: args.date },
  ]

  await db
    .insert(studySettings)
    .values({
      id: ctx.userId,
      framEditUserId: ctx.userId,
      examDateOverrides: next,
    })
    .onConflictDoUpdate({
      target: studySettings.framEditUserId,
      set: { examDateOverrides: next, updatedAt: new Date() },
    })

  return { saved: true, courseCode: args.courseCode, date: args.date }
}

async function sendReminder(args: ActionArgs, ctx: ActionContext): Promise<unknown> {
  if (!args.title || !args.body) return { error: 'title and body are required' }

  const { data: rows } = await ctx.supabase
    .from('push_subscriptions')
    .select('subscription')
    .eq('user_id', ctx.userId)

  const subs = (rows ?? []).map((r) => r.subscription).filter(Boolean)
  if (subs.length === 0) {
    return { error: 'No push subscription for this student. They have not enabled notifications.' }
  }

  let delivered = 0
  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        sub as Parameters<typeof webpush.sendNotification>[0],
        JSON.stringify({ title: args.title, body: args.body })
      )
      delivered++
    } catch {
      /* a dead subscription shouldn't fail the whole action */
    }
  }

  return { sent: delivered > 0, delivered, title: args.title }
}

/**
 * Execute a write-tool by name. Resolves the action, logs it, and returns a
 * JSON-serializable result that gets fed back to the model.
 */
export async function executeAction(
  name: string,
  args: ActionArgs,
  ctx: ActionContext
): Promise<unknown> {
  try {
    let result: unknown
    switch (name) {
      case 'save_memory':
        result = await saveMemory(args, ctx)
        break
      case 'mark_topic_complete':
        result = await markTopicComplete(args, ctx)
        break
      case 'add_to_calendar':
        result = await addToCalendar(args, ctx)
        break
      case 'set_exam_date':
        result = await setExamDate(args, ctx)
        break
      case 'send_reminder':
        result = await sendReminder(args, ctx)
        break
      case 'add_plan_to_calendar':
        result = await addPlanToCalendar(args, ctx)
        break
      case 'send_email':
        result = await sendEmailBriefing(args, ctx)
        break
      default:
        return null // not an action tool — caller handles read-tools
    }

    const isError = !!(result && typeof result === 'object' && 'error' in result)
    await logAction(ctx.userId, `agent_action:${name}`, { args, result }, isError ? 'error' : 'success')
    return result
  } catch (e) {
    const errorMessage = e instanceof Error ? e.message : String(e)
    await logAction(ctx.userId, `agent_action:${name}`, { args }, 'error', errorMessage)
    return { error: `Action failed: ${errorMessage}` }
  }
}

/** True if `name` is one of the write-tools handled by executeAction. */
export function isActionTool(name: string): boolean {
  return actionTools.some((t) => t.function.name === name)
}
