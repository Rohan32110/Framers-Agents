import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { studySettings, studentCache, automationLog } from '@/lib/db/schema'
import { eq, and, gte } from 'drizzle-orm'
import { asStudentContext, firstNameOf } from '@/lib/utils'
import { isAuthorizedCron } from '@/lib/cron-auth'
import { createSupabaseAdminClient } from '@/lib/supabase/server'
import { runAgentLoop } from '@/lib/agent/loop'
import { buildNowContext, type ExamOverride } from '@/lib/agent/merge-context'
import type { ActionContext } from '@/lib/agent/actions'
import { getStatusesForDate, dhakaDateStr } from '@/lib/agent/block-status'

export const runtime = 'nodejs'
// An LLM agent loop per user can take a while across many users.
export const maxDuration = 300

const WATCHDOG_ACTION = 'watchdog'

/** Start of the current Asia/Dhaka day, for once-per-day dedup. */
function startOfDhakaDay(): Date {
  const isoDate = buildNowContext().isoDate // YYYY-MM-DD
  return new Date(`${isoDate}T00:00:00+06:00`)
}

/**
 * Autonomous WATCHDOG — the agent that runs without a prompt.
 *
 * For each user with cached context, it runs the agent loop with ACTIONS
 * enabled and asks it to decide, on its own, whether anything is urgent enough
 * to warrant a proactive push notification — and to send one if so. The
 * decision is the model's, not a hardcoded `if daysUntil <= 3`.
 *
 * Dedup: it only runs once per user per Dhaka day (guarded via automationLog),
 * so the student is never nudged repeatedly.
 */
async function runWatchdog(): Promise<{ ran: number; nudged: number; skipped: number; failed: number; total: number }> {
  const users = await db.select().from(studySettings)
  if (users.length === 0) return { ran: 0, nudged: 0, skipped: 0, failed: 0, total: 0 }

  const supabase = await createSupabaseAdminClient()
  const dayStart = startOfDhakaDay()
  const now = buildNowContext()

  const results = await Promise.allSettled(
    users.map(async (user) => {
      // Once per day per user.
      const already = await db
        .select({ id: automationLog.id })
        .from(automationLog)
        .where(
          and(
            eq(automationLog.framEditUserId, user.framEditUserId),
            eq(automationLog.actionType, WATCHDOG_ACTION),
            gte(automationLog.executedAt, dayStart)
          )
        )
        .limit(1)
      if (already.length > 0) return 'skipped' as const

      const cacheRows = await db
        .select()
        .from(studentCache)
        .where(eq(studentCache.framEditUserId, user.framEditUserId))
        .limit(1)
      if (cacheRows.length === 0) {
        await db.insert(automationLog).values({
          framEditUserId: user.framEditUserId,
          actionType: WATCHDOG_ACTION,
          payload: { reason: 'no cached context' },
          status: 'skipped',
        })
        return 'skipped' as const
      }

      const ctx = asStudentContext(cacheRows[0].contextJson)
      const firstName = firstNameOf(ctx.student)
      const overrides = (user.examDateOverrides ?? []) as ExamOverride[]

      const actionCtx: ActionContext = {
        userId: user.framEditUserId,
        supabase,
        courses: (ctx.courses ?? []) as ActionContext['courses'],
      }

      const systemPrompt = `You are Framer, ${firstName}'s autonomous academic agent. It is ${now.full}.

You are running the daily WATCHDOG check in the background — ${firstName} did NOT ask you anything. Your job is to decide, entirely on your own, whether their situation is urgent enough to interrupt them with a push notification.

Process:
1. Use get_upcoming_exams and get_weak_topics to assess the real situation.
2. Decide: is there something genuinely time-sensitive AND actionable? (e.g. an exam/CT within 3 days where the course is below 60% complete, or a deadline tomorrow.)
3. If YES: call send_reminder ONCE with a short, specific, kind nudge naming the course and what to do. If NO: do nothing — it's fine to stay silent. Do not nudge about things that aren't urgent.
4. After deciding, reply with a one-line summary of what you did and why (this is logged, not shown to the student).

Be conservative — a notification you didn't need to send erodes trust. Only act when it clearly helps.`

      const { text, actionsTaken } = await runAgentLoop({
        systemPrompt,
        userMessage: `Run the watchdog check for ${now.weekday}, ${now.isoDate}.`,
        ctx,
        examOverrides: overrides,
        actionCtx,
        maxTokens: 400,
        maxIterations: 5,
      })

      const nudged = actionsTaken.includes('send_reminder')

      await db.insert(automationLog).values({
        framEditUserId: user.framEditUserId,
        actionType: WATCHDOG_ACTION,
        payload: { decision: text, actionsTaken, nudged },
        status: 'success',
      })

      // End-of-day reflection: review today's block execution. If anything was
      // skipped or too hard, log a day_review so the activity feed shows the
      // agent reasoning about it (carry-forward into tomorrow happens in the
      // scheduler via getCarryForward). Once per day, guarded by the watchdog dedup.
      try {
        const today = dhakaDateStr()
        const statuses = await getStatusesForDate(user.framEditUserId, today)
        if (statuses.length > 0) {
          const done = statuses.filter((s) => s.status === 'done').length
          const incomplete = statuses.filter((s) => s.status === 'skipped' || s.status === 'too_hard')
          await db.insert(automationLog).values({
            framEditUserId: user.framEditUserId,
            actionType: 'agent_reflect:day_review',
            payload: {
              result: {
                completed: done,
                total: statuses.length,
                carryForward: incomplete.map((s) => s.topic).filter(Boolean),
              },
            },
            status: 'success',
          })
        }
      } catch {
        /* reflection is best-effort */
      }

      return nudged ? ('nudged' as const) : ('ran' as const)
    })
  )

  const count = (v: string) =>
    results.filter((r) => r.status === 'fulfilled' && r.value === v).length
  const nudged = count('nudged')
  const ranOnly = count('ran')
  const skipped = count('skipped')
  const failed = results.filter((r) => r.status === 'rejected').length

  // Log failures against their user.
  await Promise.allSettled(
    results.flatMap((r, i) =>
      r.status === 'rejected'
        ? [
            db.insert(automationLog).values({
              framEditUserId: users[i]?.framEditUserId ?? 'unknown',
              actionType: WATCHDOG_ACTION,
              payload: null,
              status: 'error',
              errorMessage: r.reason instanceof Error ? r.reason.message : String(r.reason),
            }),
          ]
        : []
    )
  )

  return { ran: nudged + ranOnly, nudged, skipped, failed, total: users.length }
}

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const summary = await runWatchdog()
  return NextResponse.json(summary)
}

export { runWatchdog }
