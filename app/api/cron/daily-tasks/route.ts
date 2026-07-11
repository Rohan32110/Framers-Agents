import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { automationLog } from '@/lib/db/schema'
import { isAuthorizedCron } from '@/lib/cron-auth'
import { runMorningEmails } from '@/app/api/cron/morning-email/route'
import { runCalendarPush } from '@/app/api/cron/calendar-push/route'

export const runtime = 'nodejs'
// Email generation (Groq) + calendar pushes can take a while across many users.
export const maxDuration = 300

/**
 * Merged daily cron — fits email + calendar automation into ONE Vercel Hobby
 * cron slot (Hobby allows only 2 crons, once per day).
 *
 * Runs both jobs in sequence:
 *   1. runMorningEmails()  — briefing email to all morning-email-enabled users
 *   2. runCalendarPush()   — today's plan to Google Calendar for opt-in users
 *
 * Each job is independent and self-guards (idempotency on email, opt-in on
 * push), so a failure in one does not block the other.
 */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Sequential — both jobs read/write the same studySettings rows (googleTokens).
  // Running in parallel risks a TOCTOU race where two concurrent token refreshes
  // overwrite each other, leaving one job with an invalidated access_token.
  const [emailResult, pushResult] = [
    await Promise.allSettled([runMorningEmails()]).then((r) => r[0]),
    await Promise.allSettled([runCalendarPush()]).then((r) => r[0]),
  ]

  const email = emailResult.status === 'fulfilled'
    ? emailResult.value
    : { error: emailResult.reason instanceof Error ? emailResult.reason.message : String(emailResult.reason) }
  const calendarPush = pushResult.status === 'fulfilled'
    ? pushResult.value
    : { error: pushResult.reason instanceof Error ? pushResult.reason.message : String(pushResult.reason) }

  // Leave a trace of every scheduled invocation, even when both halves skip.
  await db.insert(automationLog).values({
    framEditUserId: 'system',
    actionType: 'daily_tasks',
    payload: { email, calendarPush },
    status: ('error' in email || 'error' in calendarPush) ? 'error' : 'success',
  }).catch(() => { /* logging must never break the cron */ })

  return NextResponse.json({ email, calendarPush })
}
