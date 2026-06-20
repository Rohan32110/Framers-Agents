import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { getStudentContext } from '@/lib/agent/context'
import Groq from 'groq-sdk'

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

export async function GET() {
  const supabase = createRouteHandlerClient({ cookies })
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const ctx = await getStudentContext(user.id)
  if (!ctx) {
    return NextResponse.json({ error: 'Could not load student context' }, { status: 500 })
  }

  const firstName = ctx.student.fullName.split(' ')[0]
  const urgentEvents = ctx.upcomingEvents.filter((e) => e.daysUntil <= 3)
  const lowProgressCourses = ctx.courses.filter((c) => c.progressPercent < 30)

  const promptContext = `
Student: ${ctx.student.fullName}, ${ctx.student.semester} semester ${ctx.student.department}
Upcoming urgent events (within 3 days): ${JSON.stringify(urgentEvents)}
Courses with low progress (<30%): ${JSON.stringify(lowProgressCourses.map((c) => ({ code: c.code, progress: c.progressPercent })))}
Days remaining in semester: ${ctx.semester?.daysRemaining ?? 'unknown'}
`.trim()

  let briefing = ''
  try {
    const response = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages: [
        {
          role: 'system',
          content: `You are Framer, a friendly academic assistant. Generate a 3-line morning briefing for ${firstName}. Be warm, specific, and actionable. Format as 3 bullet points. Use the student's real data.`,
        },
        {
          role: 'user',
          content: promptContext,
        },
      ],
      max_tokens: 200,
      temperature: 0.6,
    })
    briefing = response.choices[0].message.content ?? ''
  } catch {
    briefing = `Good morning ${firstName}! Check your upcoming deadlines and keep up your study momentum today.`
  }

  return NextResponse.json({ briefing, urgentEvents, lowProgressCourses })
}
