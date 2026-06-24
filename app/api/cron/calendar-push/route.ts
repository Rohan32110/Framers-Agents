import { db } from '@/lib/db'
import { studySettings, studentCache, automationLog } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { asStudentContext } from '@/lib/utils'
import { isAuthorizedCron } from '@/lib/cron-auth'
import {
  ensureGoogleAccessToken,
  createCalendarEvent,
  type GoogleTokens,
} from '@/lib/google-calendar'
import { buildTodayPlan } from '@/lib/agent/scheduler'
import type { ExamOverride } from '@/lib/agent/merge-context'

export const runtime = 'nodejs'

/**
 * Push today's study plan to Google Calendar for opt-in users.
 *
 * For each user who has calendarAutoPushEnabled = true AND googleTokens stored:
 * 1. Loads their cached student context
 * 2. Builds today's study plan (deterministic scheduler)
 * 3. Pushes today's study blocks to Google Calendar
 * 4. Persists refreshed tokens back to DB if refreshed
 *
 * Exported so the merged /api/cron/daily-tasks cron can call it directly.
 */
export async function runCalendarPush(): Promise<{ pushed: number; skipped: number; failed: number; total: number }> {
  const users = await db.select().from(studySettings)
  const eligibleUsers = users.filter(
    (u) => (u.calendarAutoPushEnabled ?? false) === true && u.googleTokens != null
  )

  if (eligibleUsers.length === 0) {
    return { pushed: 0, skipped: 0, failed: 0, total: 0 }
  }

  const results = await Promise.allSettled(
    eligibleUsers.map(async (user) => {
      const tokens = user.googleTokens as GoogleTokens
      if (!tokens?.access_token && !tokens?.refresh_token) {
        await db.insert(automationLog).values({
          framEditUserId: user.framEditUserId,
          actionType: 'calendar_push',
          payload: { reason: 'no google tokens' },
          status: 'skipped',
        })
        return 'skipped'
      }

      // Load cached student context
      const cacheRows = await db
        .select()
        .from(studentCache)
        .where(eq(studentCache.framEditUserId, user.framEditUserId))
        .limit(1)

      if (cacheRows.length === 0) throw new Error('No cached context for user')

      const ctx = asStudentContext(cacheRows[0].contextJson)

      // Refresh Google token if needed
      const { accessToken, refreshed, expiresAt } = await ensureGoogleAccessToken(tokens)
      if (refreshed) {
        await db
          .update(studySettings)
          .set({
            googleTokens: { ...tokens, access_token: accessToken, expires_at: expiresAt },
            updatedAt: new Date(),
          })
          .where(eq(studySettings.framEditUserId, user.framEditUserId))
      }

      const studyHours = parseFloat(user.studyHoursPerDay as string) || 1.0
      const startTime = user.preferredStartTime ?? '09:00'
      const overrides = (user.examDateOverrides ?? []) as ExamOverride[]

      // Build today's study plan
      const todayPlan = buildTodayPlan({
        courses: ctx.courses ?? [],
        events: ctx.upcomingEvents ?? [],
        overrides,
        studyHoursPerDay: studyHours,
        preferredStartTime: startTime,
      })

      if (todayPlan.blocks.length === 0) {
        await db.insert(automationLog).values({
          framEditUserId: user.framEditUserId,
          actionType: 'calendar_push',
          payload: { reason: 'no study blocks today' },
          status: 'skipped',
        })
        return 'skipped'
      }

      // Push today's study blocks to Google Calendar
      const eventsCreated: string[] = []
      for (const block of todayPlan.blocks) {
        await createCalendarEvent(accessToken, {
          summary: `[Framer] Study: ${block.courseCode}`,
          description: `Framer Agent daily study push.\n\nCourse: ${block.courseName}\nProgress: ${block.progressPercent}%\n\nFocus:\n${block.subtopics.map((s) => `• ${s}`).join('\n') || 'Continue from where you left off'}\n\n${block.reason}\n\n⚡ Auto-pushed by Framer Agent at 6:00 AM`,
          startDateTime: `${block.startISO}+06:00`,
          endDateTime: `${block.endISO}+06:00`,
          colorId: '9',
        })
        eventsCreated.push(`${block.courseCode} ${block.startLabel}`)
      }

      await db.insert(automationLog).values({
        framEditUserId: user.framEditUserId,
        actionType: 'calendar_push',
        payload: { eventsCreated: eventsCreated.length, blocks: eventsCreated },
        status: 'success',
      })

      return 'pushed'
    })
  )

  const pushed = results.filter((r) => r.status === 'fulfilled' && r.value === 'pushed').length
  const skipped = results.filter((r) => r.status === 'fulfilled' && r.value === 'skipped').length
  const failed = results.filter((r) => r.status === 'rejected').length

  // Log failures
  await Promise.allSettled(
    results.flatMap((r, i) =>
      r.status === 'rejected'
        ? [
            db.insert(automationLog).values({
              framEditUserId: eligibleUsers[i]?.framEditUserId ?? 'unknown',
              actionType: 'calendar_push',
              payload: null,
              status: 'error',
              errorMessage: r.reason instanceof Error ? r.reason.message : String(r.reason),
            }),
          ]
        : []
    )
  )

  return { pushed, skipped, failed, total: eligibleUsers.length }
}

/** Standalone cron entrypoint (kept for manual triggering / Pro plans). */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const summary = await runCalendarPush()
  return NextResponse.json(summary)
}
