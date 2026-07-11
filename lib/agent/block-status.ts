/**
 * Study-block execution feedback helpers.
 *
 * The student marks each of today's blocks done / skipped / too_hard. The agent
 * reads yesterday's incomplete blocks and carries them forward into today's plan
 * (skipped → reschedule as-is; too_hard → reschedule with extra time + weak).
 */
import { db } from '@/lib/db'
import { blockStatus } from '@/lib/db/schema'
import { and, eq } from 'drizzle-orm'

export type BlockStatusValue = 'done' | 'skipped' | 'too_hard'

export interface CarryForwardItem {
  courseCode: string
  courseName: string
  topic: string
  /** Extra minutes to allocate (too_hard items get more time). */
  extraMins: number
}

/** Asia/Dhaka YYYY-MM-DD for a Date (defaults to now). */
export function dhakaDateStr(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d)
}

/** The prior day's YYYY-MM-DD (Dhaka) relative to `dateStr`. */
export function previousDateStr(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00+06:00`)
  d.setDate(d.getDate() - 1)
  return dhakaDateStr(d)
}

/**
 * Carry-forward items for `targetDate` = the prior day's blocks that were
 * skipped or marked too_hard. `done` blocks are dropped (already studied).
 */
export async function getCarryForward(userId: string, targetDate: string): Promise<CarryForwardItem[]> {
  const prev = previousDateStr(targetDate)
  let rows
  try {
    rows = await db
      .select()
      .from(blockStatus)
      .where(and(eq(blockStatus.framEditUserId, userId), eq(blockStatus.blockDate, prev)))
  } catch {
    return [] // table missing / transient — degrade gracefully
  }

  const items: CarryForwardItem[] = []
  for (const r of rows) {
    if (r.status === 'skipped' || r.status === 'too_hard') {
      items.push({
        courseCode: r.courseCode ?? '',
        courseName: r.courseName ?? r.courseCode ?? 'Review',
        topic: r.topic ?? '',
        extraMins: r.status === 'too_hard' ? 15 : 0,
      })
    }
  }
  return items
}

/** Today's statuses for a user, for rendering card state. */
export async function getStatusesForDate(userId: string, dateStr: string) {
  try {
    return await db
      .select()
      .from(blockStatus)
      .where(and(eq(blockStatus.framEditUserId, userId), eq(blockStatus.blockDate, dateStr)))
  } catch {
    return []
  }
}
