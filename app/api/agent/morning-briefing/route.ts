import { createSupabaseAdminClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { getStudentContext } from '@/lib/agent/context'
import { runAgentLoop } from '@/lib/agent/loop'
import { firstNameOf } from '@/lib/utils'
import { buildNowContext } from '@/lib/agent/merge-context'
import { userIdFromBearer } from '@/lib/cron-auth'
import type { StudentContext as ApiStudentContext } from '@/lib/framedit-api'
import type { ActionContext } from '@/lib/agent/actions'

/**
 * Morning briefing — now a real agent loop, not a single phrased LLM call.
 *
 * The agent is given the student's context + its read AND write tools, and is
 * told to investigate today's state itself and act when something is genuinely
 * urgent (e.g. push a reminder for an exam in <48h with low progress). It then
 * returns a short briefing. This is perceive→reason→act, not templating.
 */
export async function GET(request: Request) {
  const userId = await userIdFromBearer(request.headers.get('Authorization'))
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const supabase = await createSupabaseAdminClient()

  const ctx = await getStudentContext(userId)
  if (!ctx) {
    return NextResponse.json({ error: 'Could not load student context' }, { status: 500 })
  }

  const firstName = firstNameOf(ctx.student)
  const now = buildNowContext()

  // getStudentContext returns the agent/context shape; the loop's read-tools and
  // actions accept the broader framedit-api shape. They overlap on the fields
  // used here (courses, upcomingEvents); bridge with a structural cast.
  const loopCtx = ctx as unknown as ApiStudentContext
  const actionCtx: ActionContext = {
    userId,
    supabase,
    courses: (ctx.courses ?? []) as ActionContext['courses'],
  }

  const systemPrompt = `You are Framer, ${firstName}'s autonomous academic agent. It is ${now.full}.

You are running the MORNING BRIEFING. Investigate ${firstName}'s current state using your tools, then write a short, warm briefing (3-4 bullet points, plain simple English).

Your job this run:
1. Use get_upcoming_exams and get_weak_topics to find what actually needs attention TODAY.
2. If you find something critical (an exam/CT within 48 hours AND that course is below 50% complete), call send_reminder to push ${firstName} a short nudge — don't just mention it.
3. Write the briefing: greet ${firstName}, list the 3 most important things with specific course/topic names, end with one motivating line.

Be specific — never say "study more". Take actions silently and reflect them in the briefing.`

  try {
    const { text, actionsTaken } = await runAgentLoop({
      systemPrompt,
      userMessage: `Run my morning briefing for ${now.weekday}, ${now.isoDate}.`,
      ctx: loopCtx,
      actionCtx,
      maxTokens: 600,
      maxIterations: 5,
    })

    const briefing = text || `Good morning ${firstName}! Check your upcoming deadlines and keep your momentum today.`
    return NextResponse.json({
      briefing,
      actionsTaken,
      urgentEvents: ctx.upcomingEvents.filter((e) => e.daysUntil <= 3),
      lowProgressCourses: ctx.courses.filter((c) => c.progressPercent < 30),
    })
  } catch {
    return NextResponse.json({
      briefing: `Good morning ${firstName}! Check your upcoming deadlines and keep your momentum today.`,
      actionsTaken: [],
      urgentEvents: ctx.upcomingEvents.filter((e) => e.daysUntil <= 3),
      lowProgressCourses: ctx.courses.filter((c) => c.progressPercent < 30),
    })
  }
}
