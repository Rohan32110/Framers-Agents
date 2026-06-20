import { createSupabaseServerClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import Groq from 'groq-sdk'

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

const tools: Groq.Chat.Completions.ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'get_student_context',
      description: "Get the student's full academic context — courses, syllabus progress, upcoming exams and deadlines",
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_upcoming_exams',
      description: 'Get upcoming exams, CTs, and assignment deadlines',
      parameters: {
        type: 'object',
        properties: {
          days: { type: 'number', description: 'Days ahead to look, default 14' },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_weak_topics',
      description: 'Get topics the student has not completed or struggled with',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'generate_practice_questions',
      description: "Generate practice questions from the student's actual syllabus topics",
      parameters: {
        type: 'object',
        properties: {
          courseId: { type: 'string' },
          topicTitle: { type: 'string' },
          count: { type: 'number' },
        },
        required: ['courseId'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'build_study_plan',
      description: 'Build a personalized study plan for today or this week',
      parameters: {
        type: 'object',
        properties: {
          timeframe: { type: 'string', enum: ['today', 'week'] },
        },
        required: ['timeframe'],
      },
    },
  },
]

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function getStudentContext(supabase: any, userId: string) {
  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single()

  const { data: semester } = await supabase
    .from('semesters')
    .select('*')
    .eq('is_active', true)
    .single()

  const { data: courses } = await supabase
    .from('courses')
    .select('*, syllabi(*)')
    .eq('department', profile?.department)
    .eq('semester', profile?.current_semester)

  const { data: progress } = await supabase
    .from('user_progress')
    .select('*')
    .eq('user_id', userId)

  const today = new Date().toISOString().split('T')[0]
  const in30Days = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]

  const { data: events } = await supabase
    .from('calendar_events')
    .select('*')
    .eq('section_id', profile?.class_id)
    .gte('date', today)
    .lte('date', in30Days)
    .order('date', { ascending: true })

  const { data: memory } = await supabase
    .from('agent_memory')
    .select('*')
    .eq('user_id', userId)
    .single()

  const coursesWithProgress = ((courses as any[]) || []).map((course: any) => {
    const courseProgress = ((progress as any[]) || []).find((p: any) => p.syllabus_id === course.id)
    return {
      id: course.id,
      name: course.name,
      code: course.code,
      progressPercent: courseProgress?.progress_percentage || 0,
      totalTopics: course.syllabi?.length || 0,
      completedTopics: courseProgress?.completed_topics?.length || 0,
      topics: ((course.syllabi as any[]) || []).map((s: any) => ({
        id: s.id,
        title: s.title,
        completed: courseProgress?.completed_topics?.includes(s.id) || false,
        weekNumber: s.week_number,
      })),
    }
  })

  const eventsWithDaysUntil = ((events as any[]) || []).map((e: any) => {
    const daysUntil = Math.ceil(
      (new Date(e.date).getTime() - new Date(today).getTime()) / 86400000
    )
    return { ...e, daysUntil }
  })

  return {
    profile: profile as any,
    semester: semester as any,
    courses: coursesWithProgress,
    upcomingEvents: eventsWithDaysUntil,
    memory: memory as any,
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function executeToolCall(name: string, args: any, context: any): any {
  switch (name) {
    case 'get_student_context':
      return {
        student: {
          name: context.profile?.full_name,
          department: context.profile?.department,
          semester: context.profile?.current_semester,
          section: context.profile?.section,
        },
        semester: context.semester,
        courses: context.courses,
        upcomingEvents: context.upcomingEvents,
      }

    case 'get_upcoming_exams': {
      const days = args.days || 14
      return context.upcomingEvents
        .filter((e: any) => e.daysUntil <= days)
        .map((e: any) => ({
          description: e.description,
          type: e.event_type,
          date: e.date,
          daysUntil: e.daysUntil,
        }))
    }

    case 'get_weak_topics': {
      const weakTopics: any[] = []
      for (const course of context.courses) {
        const incomplete = course.topics.filter((t: any) => !t.completed)
        if (incomplete.length > 0) {
          weakTopics.push({
            course: course.name,
            courseCode: course.code,
            incompleteTopics: incomplete.map((t: any) => t.title),
            progressPercent: course.progressPercent,
          })
        }
      }
      return {
        incompleteTopics: weakTopics,
        savedWeakTopics: context.memory?.weak_topics || [],
      }
    }

    case 'generate_practice_questions': {
      const course = context.courses.find((c: any) => c.id === args.courseId)
      if (!course) return { error: 'Course not found' }
      const topic =
        args.topicTitle ||
        course.topics.find((t: any) => !t.completed)?.title ||
        course.topics[0]?.title
      const count = args.count || 5
      return {
        course: course.name,
        topic,
        note: `Generate ${count} practice questions about "${topic}" from ${course.name}. Make them exam-style questions appropriate for a university ${context.profile?.department} student at IIUC.`,
      }
    }

    case 'build_study_plan': {
      const urgentEvents = context.upcomingEvents.filter((e: any) => e.daysUntil <= 7)
      const weakCourses = context.courses
        .filter((c: any) => c.progressPercent < 70)
        .sort((a: any, b: any) => a.progressPercent - b.progressPercent)
      return {
        timeframe: args.timeframe,
        urgentEvents,
        weakCourses: weakCourses.map((c: any) => ({
          name: c.name,
          progress: c.progressPercent,
          nextTopics: c.topics
            .filter((t: any) => !t.completed)
            .slice(0, 3)
            .map((t: any) => t.title),
        })),
        totalCoursesCount: context.courses.length,
        daysRemaining: context.semester
          ? Math.ceil(
              (new Date(context.semester.end_date).getTime() - Date.now()) / 86400000
            )
          : null,
      }
    }

    default:
      return { error: `Unknown tool: ${name}` }
  }
}

function buildSystemPrompt(context: any): string {
  const profile = context.profile
  const firstName = profile?.full_name?.split(' ')[0] || 'there'
  const courseList =
    context.courses
      .map(
        (c: any) =>
          `${c.name} (${c.code}): ${c.progressPercent}% complete, ${c.completedTopics}/${c.totalTopics} topics done`
      )
      .join('\n') || 'No courses found yet — the database may not have data yet.'

  const upcomingStr =
    context.upcomingEvents
      .slice(0, 5)
      .map(
        (e: any) =>
          `- ${e.description} (${e.event_type}) on ${e.date} — ${e.daysUntil} days away`
      )
      .join('\n') || 'No upcoming events found'

  const daysLeft = context.semester
    ? Math.ceil(
        (new Date(context.semester.end_date).getTime() - Date.now()) / 86400000
      )
    : 'unknown'

  const weakTopics = context.memory?.weak_topics || []

  return `You are Framer, the personal academic agent for ${firstName} — a semester ${profile?.current_semester || '?'} ${profile?.department || 'student'} at IIUC (International Islamic University Chittagong).

You are NOT a generic chatbot. You are their academic buddy — the smartest, most caring senior student they know. You have complete knowledge of their academic life.

WHAT YOU KNOW RIGHT NOW:
Name: ${profile?.full_name || 'Unknown'}
Department: ${profile?.department || 'Unknown'}, Semester: ${profile?.current_semester || '?'}, Section: ${profile?.section || '?'}

Their courses and progress:
${courseList}

Upcoming exams and deadlines:
${upcomingStr}

Days left in semester: ${daysLeft}
Previously noted weak areas: ${weakTopics.length > 0 ? weakTopics.join(', ') : 'None recorded yet'}

YOUR PERSONALITY:
- Warm, encouraging, and direct — like a brilliant senior friend
- Always specific — use their actual course names, actual topics, actual dates
- Proactively mention urgent things even if not asked
- Never robotic, never generic, never vague
- Simple clear English (many IIUC students are non-native English speakers)
- Use bold, bullet points, and structure to make responses easy to scan

YOUR RULES:
1. ALWAYS call the relevant tools before answering — never guess
2. If any exam or CT is within 3 days, mention it immediately at the start
3. When giving a study plan, name specific topics from their actual syllabus
4. Never make up course content or invent topic names
5. If the database has no course data yet, tell the student honestly and suggest they set up their profile

IIUC CONTEXT:
- Week starts Saturday (Fri is weekend, not Sun)
- CT = Class Test (short mid-term quiz, not final exam)
- Assignment deadlines are very strict at IIUC
- The student's section is ${profile?.section || '?'} in ${profile?.department || '?'}

If this is the first message of the conversation, start with:
"Hey ${firstName}! Here's what's on your academic radar right now:" then give the 3 most urgent things from their real data.`
}

export async function POST(request: Request) {
  try {
    const supabase = await createSupabaseServerClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (!user || authError) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { message, conversationHistory = [] } = await request.json()

    if (!message) {
      return NextResponse.json({ error: 'Message required' }, { status: 400 })
    }

    const context = await getStudentContext(supabase, user.id)
    const systemPrompt = buildSystemPrompt(context)

    const messages: any[] = [
      { role: 'system', content: systemPrompt },
      ...conversationHistory.slice(-8).map((m: any) => ({
        role: m.role,
        content: m.content,
      })),
      { role: 'user', content: message },
    ]

    let finalResponse = ''
    let iterations = 0
    const MAX_ITERATIONS = 6

    while (iterations < MAX_ITERATIONS) {
      iterations++

      const response = await groq.chat.completions.create({
        model: 'llama-3.3-70b-versatile',
        messages,
        tools,
        tool_choice: 'auto',
        max_tokens: 1500,
        temperature: 0.7,
      })

      const choice = response.choices[0]
      const assistantMsg = choice.message

      messages.push(assistantMsg)

      if (choice.finish_reason === 'tool_calls' && assistantMsg.tool_calls?.length) {
        for (const toolCall of assistantMsg.tool_calls) {
          let result
          try {
            result = executeToolCall(
              toolCall.function.name,
              JSON.parse(toolCall.function.arguments || '{}'),
              context
            )
          } catch (e) {
            result = { error: `Tool execution failed: ${e}` }
          }
          messages.push({
            role: 'tool',
            tool_call_id: toolCall.id,
            content: JSON.stringify(result),
          })
        }
        continue
      }

      finalResponse =
        assistantMsg.content || "I couldn't generate a response. Please try again."
      break
    }

    try {
      await supabase.from('agent_conversations').insert([
        { user_id: user.id, role: 'user', content: message },
        { user_id: user.id, role: 'assistant', content: finalResponse },
      ])
      await supabase.from('agent_memory').upsert(
        {
          user_id: user.id,
          total_sessions: (context.memory?.total_sessions || 0) + 1,
          last_active: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
    } catch (dbErr) {
      console.error('[v0] DB save error:', dbErr)
    }

    return NextResponse.json({ response: finalResponse })
  } catch (error: any) {
    console.error('[v0] Agent chat error:', error)
    return NextResponse.json(
      {
        error: 'Agent error',
        detail: error.message,
      },
      { status: 500 }
    )
  }
}
