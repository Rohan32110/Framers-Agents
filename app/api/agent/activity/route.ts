import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { automationLog } from '@/lib/db/schema'
import { eq, desc } from 'drizzle-orm'

export const runtime = 'nodejs'

/**
 * GET /api/agent/activity
 *
 * Returns the authenticated student's most recent agent actions from the
 * automation log, shaped for the live "Agent activity" card.
 *
 * Auth: Framedit Supabase JWT in the Authorization header (Bearer ...).
 * framEditUserId == the JWT sub claim.
 */

function getUserIdFromAuth(authHeader: string | null): string | null {
  if (!authHeader) return null
  try {
    const token = authHeader.replace('Bearer ', '')
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString())
    return payload.sub ?? null
  } catch {
    return null
  }
}

/** Human-readable label + kind for each logged action type. */
function describe(actionType: string, payload: unknown): { label: string; kind: string } {
  const p = (payload ?? {}) as Record<string, unknown>
  const result = (p.result ?? {}) as Record<string, unknown>
  const args = (p.args ?? {}) as Record<string, unknown>
  const summary = (p.summary ?? {}) as Record<string, unknown>

  switch (actionType) {

    // Write-tool completions
    case 'agent_action:save_memory': {
      const topic = typeof p.topic === 'string' ? p.topic : typeof result.topic === 'string' ? result.topic : ''
      const pref = typeof p.preference === 'string' ? p.preference : ''
      if (topic) return { label: `Noted weak topic: "${topic}"`, kind: 'memory' }
      if (pref) return { label: `Saved your preference: "${pref}"`, kind: 'memory' }
      return { label: 'Saved what I learned about you', kind: 'memory' }
    }
    case 'agent_action:mark_topic_complete': {
      const topic = typeof result.topic === 'string' ? result.topic : typeof args.topic === 'string' ? args.topic : ''
      const course = typeof result.course === 'string' ? result.course : typeof args.courseCode === 'string' ? args.courseCode : ''
      if (topic && course) return { label: `Marked "${topic}" complete in ${course}`, kind: 'progress' }
      if (topic) return { label: `Marked "${topic}" complete`, kind: 'progress' }
      return { label: 'Updated your syllabus progress', kind: 'progress' }
    }
    case 'agent_action:add_to_calendar': {
      const title = typeof result.title === 'string' ? result.title : typeof args.title === 'string' ? args.title : ''
      const time = typeof args.startDatetime === 'string' ? args.startDatetime.slice(11, 16) : ''
      if (title && time) return { label: `Added "${title}" to calendar at ${time}`, kind: 'calendar' }
      if (title) return { label: `Added "${title}" to your calendar`, kind: 'calendar' }
      return { label: 'Added an event to your calendar', kind: 'calendar' }
    }
    case 'agent_action:set_exam_date': {
      const code = typeof result.courseCode === 'string' ? result.courseCode : typeof args.courseCode === 'string' ? args.courseCode : ''
      const date = typeof args.date === 'string' ? args.date : ''
      if (code && date) return { label: `Set ${code} exam date -> ${date}`, kind: 'exam' }
      if (code) return { label: `Updated ${code} exam date`, kind: 'exam' }
      return { label: 'Updated an exam date', kind: 'exam' }
    }
    case 'agent_action:send_reminder': {
      const msg = typeof args.message === 'string' ? args.message : ''
      if (msg) {
        const snippet = msg.length > 50 ? msg.slice(0, 50) + '...' : msg
        return { label: `Sent reminder: "${snippet}"`, kind: 'reminder' }
      }
      return { label: 'Sent you a push notification', kind: 'reminder' }
    }

    // Agent loop stages
    case 'agent_stage:thinking': {
      const msg = typeof p.message === 'string' ? p.message : ''
      const snippet = msg.length > 60 ? msg.slice(0, 60) + '...' : msg
      if (snippet) return { label: `Reading: "${snippet}"`, kind: 'reading' }
      return { label: 'Reading your request', kind: 'reading' }
    }
    case 'agent_stage:responding':
      return { label: 'Composing your answer', kind: 'planning' }

    // Read-tool calls with specific labels from result summaries
    case 'agent_read:get_upcoming_exams': {
      const count = typeof summary.count === 'number' ? summary.count : null
      const nearest = summary.nearest as { course?: string; daysUntil?: number } | null
      if (count === 0) return { label: 'Checked your exams -- none coming up', kind: 'reading' }
      if (nearest?.course) {
        const n = nearest.daysUntil
        const when = n === 0 ? 'TODAY' : n === 1 ? 'tomorrow' : `in ${n} days`
        const name = nearest.course.split(/[\s(]/)[0]
        return { label: `Found ${count} exam${count === 1 ? '' : 's'} -- next: ${name} ${when}`, kind: 'reading' }
      }
      return { label: count !== null ? `Found ${count} upcoming exam${count === 1 ? '' : 's'}` : 'Checked upcoming exams', kind: 'reading' }
    }
    case 'agent_read:get_weak_topics': {
      const count = typeof summary.count === 'number' ? summary.count : null
      const courses = Array.isArray(summary.courses) ? (summary.courses as string[]) : []
      const weakest = summary.weakest as { course?: string; pct?: number } | null
      if (count === 0) return { label: 'Checked progress -- all courses on track', kind: 'reading' }
      if (weakest?.course) {
        const short = weakest.course.split(' ').slice(0, 3).join(' ')
        return { label: `${count} course${count === 1 ? '' : 's'} need attention -- weakest: ${short} (${weakest.pct}%)`, kind: 'reading' }
      }
      if (courses.length > 0) {
        return { label: `${count} course${count === 1 ? '' : 's'} need attention: ${courses.slice(0, 2).join(', ')}`, kind: 'reading' }
      }
      return { label: count !== null ? `Found ${count} course${count === 1 ? '' : 's'} to work on` : 'Reviewed course progress', kind: 'reading' }
    }
    case 'agent_read:generate_practice_questions': {
      const cName = typeof summary.courseName === 'string' ? summary.courseName : typeof args.courseName === 'string' ? args.courseName : ''
      const topic = typeof summary.topic === 'string' ? summary.topic : ''
      const qCount = typeof summary.count === 'number' ? summary.count : 5
      const shortCourse = cName.split(' ').slice(0, 3).join(' ')
      if (topic && cName) return { label: `Preparing ${qCount} questions on "${topic}" (${shortCourse})`, kind: 'reading' }
      if (cName) return { label: `Preparing ${qCount} questions on ${shortCourse}`, kind: 'reading' }
      return { label: 'Preparing practice questions', kind: 'reading' }
    }
    case 'agent_read:build_study_plan': {
      const tf = typeof summary.timeframe === 'string' ? summary.timeframe : 'today'
      const examCount = typeof summary.examCount === 'number' ? summary.examCount : 0
      const courseCount = typeof summary.courseCount === 'number' ? summary.courseCount : 0
      const details = [
        courseCount > 0 ? `${courseCount} course${courseCount === 1 ? '' : 's'}` : null,
        examCount > 0 ? `${examCount} urgent exam${examCount === 1 ? '' : 's'}` : null,
      ].filter(Boolean).join(', ')
      const timeLabel = tf === 'week' ? "this week's" : "today's"
      return { label: `Building ${timeLabel} plan${details ? ` (${details})` : ''}`, kind: 'planning' }
    }

    // Reflection passes
    case 'agent_reflect:study_plan':
      return { label: 'Reviewing the plan for conflicts and urgent exams', kind: 'planning' }
    case 'agent_reflect:day_review':
      return { label: "Reviewed today's study blocks and carry-forward", kind: 'planning' }

    // Study-block feedback
    case 'block_status:done': {
      const topic = typeof result.topic === 'string' ? result.topic : typeof p.topic === 'string' ? p.topic : ''
      return { label: topic ? `Completed "${topic}"` : 'Completed a study block', kind: 'progress' }
    }
    case 'block_status:skipped': {
      const topic = typeof result.topic === 'string' ? result.topic : typeof p.topic === 'string' ? p.topic : ''
      return { label: topic ? `Skipped "${topic}" -- will carry forward tomorrow` : 'Rescheduled a block to tomorrow', kind: 'planning' }
    }
    case 'block_status:too_hard': {
      const topic = typeof result.topic === 'string' ? result.topic : typeof p.topic === 'string' ? p.topic : ''
      return { label: topic ? `Flagged "${topic}" as tough -- added extra time tomorrow` : 'Flagged a tough topic', kind: 'memory' }
    }

    // Cron automations
    case 'watchdog':
      return { label: 'Watchdog ran -- checked your schedule for risks', kind: 'watchdog' }
    case 'morning_email': {
      const to = typeof p.to === 'string' ? p.to : ''
      return { label: to ? `Morning briefing sent to ${to}` : 'Sent your morning briefing email', kind: 'email' }
    }
    case 'calendar_push': {
      const count = typeof p.count === 'number' ? p.count : null
      return { label: count !== null ? `Pushed ${count} study block${count === 1 ? '' : 's'} to your calendar` : "Pushed today's plan to your calendar", kind: 'calendar' }
    }
    case 'framedit_sync':
      return { label: 'Synced your latest course data from Framedit', kind: 'sync' }
    case 'daily_tasks':
      return { label: 'Daily automations ran', kind: 'sync' }

    default:
      return { label: actionType.replace(/^agent_(?:action|read|stage|reflect):/, '').replace(/_/g, ' '), kind: 'generic' }
  }
}

export async function GET(request: Request) {
  const userId = getUserIdFromAuth(request.headers.get('Authorization'))
  if (!userId) {
    return NextResponse.json({ activity: [] }, { status: 200 })
  }

  try {
    const rows = await db
      .select({
        id: automationLog.id,
        actionType: automationLog.actionType,
        payload: automationLog.payload,
        status: automationLog.status,
        executedAt: automationLog.executedAt,
      })
      .from(automationLog)
      .where(eq(automationLog.framEditUserId, userId))
      .orderBy(desc(automationLog.executedAt))
      .limit(25)

    const activity = rows
      .filter((r) => r.status !== 'skipped')
      .map((r) => {
        const { label, kind } = describe(r.actionType, r.payload)
        return { id: r.id, label, kind, status: r.status, at: r.executedAt }
      })

    return NextResponse.json({ activity })
  } catch {
    return NextResponse.json({ activity: [] }, { status: 200 })
  }
}
