import { NextResponse } from 'next/server'
import Groq from 'groq-sdk'
import type { StudentContext } from '@/lib/framedit-api'

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

const tools: Groq.Chat.Completions.ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'get_upcoming_exams',
      description: 'List the upcoming exams and assignment deadlines from the student context',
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
      description: 'Get courses and topics the student has not completed yet',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'generate_practice_questions',
      description: "Generate practice questions for a specific course from the student's syllabus",
      parameters: {
        type: 'object',
        properties: {
          courseName: { type: 'string' },
          topic: { type: 'string' },
          count: { type: 'number' },
        },
        required: ['courseName'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'build_study_plan',
      description: 'Build a personalised study plan for today or this week',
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

function executeToolCall(
  name: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  args: any,
  ctx: StudentContext
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): any {
  switch (name) {
    case 'get_upcoming_exams': {
      const days = args.days || 14
      const exams = ctx.upcomingExams ?? ctx.upcomingEvents?.filter(e => e.eventType === 'exam' || e.eventType === 'ct') ?? []
      return exams
        .filter((e) => {
          const d = Math.ceil((new Date(e.date).getTime() - Date.now()) / 86400000)
          return d <= days
        })
        .map((e) => ({
          course: (e as {course?: string}).course ?? (e as {description?: string}).description ?? '',
          date: e.date,
          daysUntil: Math.ceil((new Date(e.date).getTime() - Date.now()) / 86400000),
        }))
    }

    case 'get_weak_topics': {
      const progress = ctx.syllabusProgress ?? []
      const courseProgress = ctx.courses?.filter(c => c.totalTopics > 0 && c.progressPercent < 70).map(c => ({
        course: c.name,
        completed: c.completedTopics,
        total: c.totalTopics,
        percentDone: c.progressPercent,
      })) ?? []
      if (progress.length > 0) {
        return progress
          .filter((p) => p.total > 0 && p.completed / p.total < 0.7)
          .map((p) => ({
            course: p.course,
            completed: p.completed,
            total: p.total,
            percentDone: Math.round((p.completed / p.total) * 100),
          }))
      }
      return courseProgress
    }

    case 'generate_practice_questions': {
      const course = ctx.courses?.find(
        (c) => c.name?.toLowerCase().includes(args.courseName.toLowerCase())
      )
      if (!course) return { error: `Course "${args.courseName}" not found in student data` }
      return {
        course: course.name,
        topic: args.topic || '(general)',
        count: args.count || 5,
        instruction: `Generate ${args.count || 5} exam-style practice questions about "${args.topic || 'the main topics'}" from ${course.name} (${course.code}). Tailor them for a ${ctx.student.department} student at IIUC semester ${ctx.student.semester}.`,
      }
    }

    case 'build_study_plan': {
      const allEvents = ctx.upcomingExams ?? ctx.upcomingEvents ?? []
      const urgentExams = allEvents.filter((e) => {
        const d = Math.ceil((new Date(e.date).getTime() - Date.now()) / 86400000)
        return d <= 7
      })
      const weakCourses = (ctx.syllabusProgress ?? [])
        .filter((p) => p.total > 0 && p.completed / p.total < 0.7)
        .sort((a, b) => a.completed / a.total - b.completed / b.total)
      return {
        timeframe: args.timeframe,
        urgentExams,
        weakCourses,
        allCourses: (ctx.courses ?? []).map((c) => ({ name: c.name, code: c.code, teacher: c.teacher })),
      }
    }

    default:
      return { error: `Unknown tool: ${name}` }
  }
}

function buildSystemPrompt(ctx: StudentContext): string {
  const rawName = ctx.student?.fullName ?? ctx.student?.name ?? 'Student'
  const firstName = rawName.split(' ')[0]

  const courseList = (ctx.courses ?? [])
    .map((c) => {
      const prog = (ctx.syllabusProgress ?? []).find((p) => p.course === c.name)
      const pct = c.progressPercent ?? (prog ? Math.round((prog.completed / prog.total) * 100) : 0)
      const completed = c.completedTopics ?? prog?.completed ?? 0
      const total = c.totalTopics ?? prog?.total ?? 0
      return `  - ${c.name} (${c.code}) | Teacher: ${c.teacher} | Progress: ${pct}% (${completed}/${total} topics)`
    })
    .join('\n')

  const allEvents = ctx.upcomingExams ?? ctx.upcomingEvents ?? []
  const examList =
    allEvents
      .slice(0, 6)
      .map((e) => {
        const d = Math.ceil((new Date(e.date).getTime() - Date.now()) / 86400000)
        const label = (e as {course?: string}).course ?? (e as {description?: string}).description ?? ''
        return `  - ${label} on ${e.date} (${d <= 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`})`
      })
      .join('\n') || '  None found'

  const assignmentList =
    (ctx.assignments ?? [])
      .filter((a) => !a.submitted)
      .slice(0, 5)
      .map((a) => {
        const d = Math.ceil((new Date(a.dueDate).getTime() - Date.now()) / 86400000)
        return `  - ${a.course}: "${a.title}" due in ${d} days`
      })
      .join('\n') || '  None pending'

  const weakTopics = ctx.agentMemory?.weakTopics?.join(', ') || 'None recorded'
  const studyGoals = ctx.agentMemory?.studyGoals || 'Not set'

  return `You are Framer — the personal academic agent for ${firstName}, a Semester ${ctx.student?.semester ?? '?'} ${ctx.student?.department ?? 'Unknown'} student (Section ${ctx.student?.section ?? '?'}) at IIUC (International Islamic University Chittagong).

You are NOT a generic chatbot. You are their smartest, most caring senior — you know their exact academic situation and speak directly about it.

STUDENT DATA (live from Framedit):
Name: ${rawName}
Department: ${ctx.student.department} | Semester: ${ctx.student.semester} | Section: ${ctx.student.section}
${ctx.student.cgpa ? `CGPA: ${ctx.student.cgpa}` : ''}

COURSES & PROGRESS:
${courseList || '  No course data found yet'}

UPCOMING EXAMS:
${examList}

PENDING ASSIGNMENTS:
${assignmentList}

PREVIOUSLY NOTED WEAK AREAS: ${weakTopics}
STUDENT GOALS: ${studyGoals}

YOUR BEHAVIOUR:
- Always be specific — name actual courses, actual topics, actual dates from the data above
- If any exam is within 3 days, mention it at the very start of your reply
- Use bullet points and bold text to make responses easy to scan
- Tone: warm, direct, encouraging — like a brilliant senior friend, not a robot
- Use simple English (many IIUC students are non-native speakers)
- Never invent course content or topic names that aren't in the student data
- Always call the relevant tools before answering factual questions about their schedule

IIUC CONTEXT:
- Week starts Saturday, Friday is the weekend
- CT = Class Test (short mid-term quiz, not final)
- Assignment deadlines at IIUC are strict — always flag them early
- Section: ${ctx.student.section} in ${ctx.student.department}

On the FIRST message of a conversation, start with:
"Hey ${firstName}! Here's what's on your academic radar right now:" and list the 3 most urgent things from their real data.`
}

export async function POST(request: Request) {
  try {
    const { message, studentContext, conversationHistory = [] } = await request.json()

    if (!message) {
      return NextResponse.json({ error: 'Message required' }, { status: 400 })
    }

    if (!process.env.GROQ_API_KEY) {
      return NextResponse.json(
        { error: 'Configuration error', detail: 'GROQ_API_KEY is not set' },
        { status: 500 }
      )
    }

    // Build system prompt from client-provided context (or minimal fallback)
    const ctx: StudentContext = studentContext ?? {
      student: { id: '', name: 'Student', email: '', department: 'Unknown', semester: 1, section: '?' },
      courses: [],
      upcomingExams: [],
      assignments: [],
      syllabusProgress: [],
    }

    const systemPrompt = buildSystemPrompt(ctx)

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const messages: any[] = [
      { role: 'system', content: systemPrompt },
      ...conversationHistory.slice(-10).map((m: { role: string; content: string }) => ({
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

      const completion = await groq.chat.completions.create({
        model: 'llama-3.3-70b-versatile',
        messages,
        tools,
        tool_choice: 'auto',
        max_tokens: 1500,
        temperature: 0.7,
      })

      const choice = completion.choices[0]
      const assistantMsg = choice.message

      messages.push(assistantMsg)

      if (choice.finish_reason === 'tool_calls' && assistantMsg.tool_calls?.length) {
        for (const toolCall of assistantMsg.tool_calls) {
          let result
          try {
            result = executeToolCall(
              toolCall.function.name,
              JSON.parse(toolCall.function.arguments || '{}'),
              ctx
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

      finalResponse = assistantMsg.content || "I couldn't generate a response. Please try again."
      break
    }

    if (!finalResponse) {
      finalResponse = 'Reached maximum tool iterations. Please try rephrasing your question.'
    }

    return NextResponse.json({ response: finalResponse })
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error)
    console.error('[v0] Agent chat error:', msg)
    return NextResponse.json(
      { error: 'Agent error', detail: msg },
      { status: 500 }
    )
  }
}
