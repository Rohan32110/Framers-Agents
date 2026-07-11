/**
 * Study-block execution feedback — done / skipped / too_hard.
 *
 * POST records a block's status for a day; GET returns a day's statuses. On
 * 'done' we advance syllabus progress; on 'too_hard' we record the topic as a
 * weak area. Everything is logged to the automation feed so the activity card
 * reflects it. Auth: Framedit Supabase JWT (Bearer), same as every other route.
 */
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { blockStatus, automationLog } from '@/lib/db/schema'
import { userIdFromBearer } from '@/lib/cron-auth'
import { createSupabaseAdminClient } from '@/lib/supabase/server'
import { executeAction, type ActionContext } from '@/lib/agent/actions'
import { getStatusesForDate, dhakaDateStr, type BlockStatusValue } from '@/lib/agent/block-status'

export const runtime = 'nodejs'

const VALID: BlockStatusValue[] = ['done', 'skipped', 'too_hard']

export async function GET(request: Request) {
  const userId = await userIdFromBearer(request.headers.get('Authorization'))
  if (!userId) return NextResponse.json({ statuses: [] }, { status: 200 })

  const url = new URL(request.url)
  const date = url.searchParams.get('date') ?? dhakaDateStr()
  const rows = await getStatusesForDate(userId, date)
  return NextResponse.json({ statuses: rows })
}

export async function POST(request: Request) {
  const userId = await userIdFromBearer(request.headers.get('Authorization'))
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const { blockDate, blockKey, courseCode, courseName, topic, status } = body as {
    blockDate?: string; blockKey?: string; courseCode?: string
    courseName?: string; topic?: string; status?: string
  }

  if (!blockKey || !status || !VALID.includes(status as BlockStatusValue)) {
    return NextResponse.json({ error: 'blockKey and a valid status are required' }, { status: 400 })
  }
  const date = blockDate || dhakaDateStr()

  // Upsert the status (one row per user/date/block).
  await db
    .insert(blockStatus)
    .values({
      framEditUserId: userId,
      blockDate: date,
      blockKey,
      courseCode: courseCode ?? null,
      courseName: courseName ?? null,
      topic: topic ?? null,
      status,
    })
    .onConflictDoUpdate({
      target: [blockStatus.framEditUserId, blockStatus.blockDate, blockStatus.blockKey],
      set: { status, topic: topic ?? null, updatedAt: new Date() },
    })

  // Side effects: 'done' advances syllabus progress, 'too_hard' records weakness.
  // These reuse the agent's own write-tools so they log + behave identically.
  if ((status === 'done' || status === 'too_hard') && courseName && topic) {
    try {
      const supabase = await createSupabaseAdminClient()
      const ctx: ActionContext = { userId, supabase, courses: [] }
      if (status === 'done') {
        await executeAction('mark_topic_complete', { courseName, topicTitle: topic, completed: true }, ctx)
      } else {
        await executeAction('save_memory', { weakTopics: [topic] }, ctx)
      }
    } catch {
      // Side effect is best-effort; the status itself is already saved.
    }
  }

  // Log to the activity feed.
  await db
    .insert(automationLog)
    .values({
      framEditUserId: userId,
      actionType: `block_status:${status}`,
      payload: { result: { topic, courseName, blockKey, date } },
      status: 'success',
    })
    .catch(() => { /* logging must never break the action */ })

  return NextResponse.json({ ok: true })
}
