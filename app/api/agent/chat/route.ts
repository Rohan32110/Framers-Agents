import { NextResponse } from 'next/server'
import Groq from 'groq-sdk'
import type { StudentContext } from '@/lib/framedit-api'

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

const tools: Groq.Chat.Completions.ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'get_upcoming_exams',
      description: 'List upcoming exams and CTs from student context',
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
      description: 'Get courses and topics the student has not completed yet, sorted by urgency',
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
      description: 'Build a personalised study plan for today or this week with time blocks',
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
function executeToolCall(name: string, args: any, ctx: StudentContext): any {
  switch (name) {
    case 'get_upcoming_exams': {
      const days = args.days || 14
      const exams = ctx.upcomingExams ?? ctx.upcomingEvents?.filter(
        (e) => e.eventType === 'exam' || e.eventType === 'ct'
      ) ?? []
      return exams
        .filter((e) => {
          const d = Math.ceil((new Date(e.date).getTime() - Date.now()) / 86400000)
          return d <= days
        })
        .map((e) => ({
          course: (e as { course?: string }).course ?? (e as { description?: string }).description ?? '',
          date: e.date,
          daysUntil: Math.ceil((new Date(e.date).getTime() - Date.now()) / 86400000),
        }))
    }

    case 'get_weak_topics': {
      const progress = ctx.syllabusProgress ?? []
      if (progress.length > 0) {
        return progress
          .filter((p) => p.total > 0 && p.completed / p.total < 0.7)
          .sort((a, b) => a.completed / a.total - b.completed / b.total)
          .map((p) => ({
            course: p.course,
            completed: p.completed,
            total: p.total,
            percentDone: Math.round((p.completed / p.total) * 100),
          }))
      }
      return (ctx.courses ?? [])
        .filter((c) => c.totalTopics > 0 && (c.progressPercent ?? 0) < 70)
        .sort((a, b) => (a.progressPercent ?? 0) - (b.progressPercent ?? 0))
        .map((c) => ({
          course: c.name,
          code: c.code,
          completed: c.completedTopics,
          total: c.totalTopics,
          percentDone: c.progressPercent ?? 0,
          incompleteTopics: (c.topics ?? []).filter((t) => !t.completed).map((t) => t.title),
        }))
    }

    case 'generate_practice_questions': {
      const course = ctx.courses?.find(
        (c) => c.name?.toLowerCase().includes(args.courseName.toLowerCase())
      )
      if (!course) return { error: `Course "${args.courseName}" not found` }
      const incompleteTopics = (course.topics ?? []).filter((t) => !t.completed).map((t) => t.title)
      return {
        course: course.name,
        code: course.code,
        topic: args.topic || incompleteTopics[0] || 'general',
        count: args.count || 5,
        incompleteTopics,
        instruction: `Generate ${args.count || 5} exam-style practice questions about "${args.topic || incompleteTopics[0] || 'the main topics'}" from ${course.name} (${course.code}). Each question needs a clear answer. Format as: {"type":"quiz","questions":[{"q":"...","a":"...","topic":"..."}]}`,
      }
    }

    case 'build_study_plan': {
      const allEvents = ctx.upcomingExams ?? ctx.upcomingEvents ?? []
      const urgentExams = allEvents
        .filter((e) => {
          const d = Math.ceil((new Date(e.date).getTime() - Date.now()) / 86400000)
          return d <= 7
        })
        .sort((a, b) => {
          const da = Math.ceil((new Date(a.date).getTime() - Date.now()) / 86400000)
          const db = Math.ceil((new Date(b.date).getTime() - Date.now()) / 86400000)
          return da - db
        })

      const weakCourses = (ctx.courses ?? [])
        .filter((c) => c.totalTopics > 0 && (c.progressPercent ?? 0) < 70)
        .sort((a, b) => (a.progressPercent ?? 0) - (b.progressPercent ?? 0))
        .map((c) => ({
          name: c.name,
          code: c.code,
          pct: c.progressPercent ?? 0,
          nextTopics: (c.topics ?? []).filter((t) => !t.completed).slice(0, 3).map((t) => t.title),
        }))

      return {
        timeframe: args.timeframe,
        urgentExams,
        weakCourses,
        instruction: `Build a structured study plan. Output EXACTLY this JSON format:
{"type":"study_plan","blocks":[
  {"time":"9:00 AM - 10:30 AM","course":"Course Name","topic":"Specific Topic Title","reason":"Why this topic matters now"}
]}
Include 3-5 blocks. Pick topics from the weakCourses data above — use real topic names, not generic ones.`,
      }
    }

    default:
      return { error: `Unknown tool: ${name}` }
  }
}

function buildSystemPrompt(ctx: StudentContext, studyHours?: number, examOverrides?: Array<{ courseCode: string; date: string }>): string {
  const rawName = ctx.student?.fullName ?? ctx.student?.name ?? 'Student'
  const firstName = rawName.split(' ')[0]

  // IMPORTANT TERMINOLOGY:
  // Each course has exactly 8 SEGMENTS (main topics). Under each segment there are multiple SUBTOPICS.
  // The Framedit API returns `topics` which are the SUBTOPICS (the leaf-level items).
  // We group subtopics into 8 segments (every Math.ceil(totalSubtopics/8) subtopics per segment).

  const courseList = (ctx.courses ?? [])
    .map((c) => {
      const prog = (ctx.syllabusProgress ?? []).find((p) => p.course === c.name)
      const pct = c.progressPercent ?? (prog ? Math.round((prog.completed / prog.total) * 100) : 0)
      const completedSubtopics = c.completedTopics ?? prog?.completed ?? 0
      const totalSubtopics = c.totalTopics ?? prog?.total ?? 0
      const totalSegments = 8  // Always exactly 8 segments per course
      // Estimate completed segments based on subtopic ratio
      const completedSegments = totalSubtopics > 0 ? Math.round((completedSubtopics / totalSubtopics) * 8) : 0
      const nextSubtopics = (c.topics ?? []).filter((t) => !t.completed).slice(0, 3).map((t) => t.title).join(', ')
      return `  - ${c.name} (${c.code}) | Teacher: ${c.teacher} | Progress: ${pct}%\n    Subtopics: ${completedSubtopics}/${totalSubtopics} | Segments: ~${completedSegments}/${totalSegments}${nextSubtopics ? `\n    Next subtopics: ${nextSubtopics}` : ''}`
    })
    .join('\n')

  const allEvents = ctx.upcomingExams ?? ctx.upcomingEvents ?? []
  const examList =
    allEvents
      .sort((a, b) => {
        const da = Math.ceil((new Date(a.date).getTime() - Date.now()) / 86400000)
        const db = Math.ceil((new Date(b.date).getTime() - Date.now()) / 86400000)
        return da - db
      })
      .slice(0, 6)
      .map((e) => {
        const d = Math.ceil((new Date(e.date).getTime() - Date.now()) / 86400000)
        const label = (e as { course?: string }).course ?? (e as { description?: string }).description ?? ''
        return `  - ${label} on ${e.date} (${d <= 0 ? 'TODAY' : d === 1 ? 'TOMORROW' : `in ${d} days`})`
      })
      .join('\n') || '  None found'

  const weakTopicsMemory = ctx.agentMemory?.weakTopics?.join(', ') || 'None recorded yet'

  // Detect urgent conditions to pre-populate agent awareness
  const urgentAlerts: string[] = []
  allEvents
    .filter((e) => {
      const d = Math.ceil((new Date(e.date).getTime() - Date.now()) / 86400000)
      return (e.eventType === 'exam' || e.eventType === 'ct') && d <= 3
    })
    .forEach((e) => {
      const desc = e.description.toLowerCase()
      const course = (ctx.courses ?? []).find(
        (c) => desc.includes(c.code.toLowerCase()) || desc.includes(c.name.toLowerCase().split(' ')[0])
      )
      const pct = course?.progressPercent ?? 100
      if (pct < 50) {
        const d = Math.ceil((new Date(e.date).getTime() - Date.now()) / 86400000)
        urgentAlerts.push(
          `!!! URGENT: ${e.description} in ${d} days, ${course?.name ?? 'course'} only ${pct}% complete !!!`
        )
      }
    })

  // Build study timeline context if settings provided
  const studyTimelineNote = studyHours
    ? `\nSTUDY SETTINGS: ${studyHours} hours/day scheduled. Use this when building plans.`
    : ''
  const examOverrideNote = examOverrides && examOverrides.length > 0
    ? `\nMANUAL EXAM OVERRIDES: ${examOverrides.map((o) => `${o.courseCode} → ${o.date}`).join(', ')}`
    : ''

  return `You are Framer — the personal academic agent for ${firstName}, a Semester ${ctx.student?.semester ?? '?'} ${ctx.student?.department ?? 'Unknown'} student (Section ${ctx.student?.section ?? '?'}) at IIUC (International Islamic University Chittagong).

You are NOT a chatbot. You are an intelligent agent that DOES things. You create plans, generate quizzes, break down assignments, and proactively manage their academic life.

CRITICAL TERMINOLOGY — you MUST use these terms correctly:
- SEGMENT: Each course is divided into exactly 8 SEGMENTS (the main topic groups). Think "Chapter 1 through Chapter 8". There are ALWAYS 8 segments per course, no more, no less.
- SUBTOPIC: Under each segment, there are multiple SUBTOPICS (the individual items to study, shown as checkboxes in the syllabus view).
- The Framedit API gives you a flat list of "topics" — these are actually the SUBTOPICS. Segments are derived by grouping subtopics.

WHEN ANSWERING QUESTIONS ABOUT COUNTS:
- "How many segments?" → Always 8 per course (so 11 courses = 88 segments total).
- "How many subtopics?" → Count the individual topics from the topics[] array (these are the checkboxes).
- "How many main topics?" → This means SEGMENTS → always 8 per course.
- "How many chapters?" → Treat as SEGMENTS → always 8.
- NEVER answer "main topics number" with the subtopic count. That is always wrong.
${studyTimelineNote}${examOverrideNote}

STUDENT DATA (live from Framedit):
Name: ${rawName}
Department: ${ctx.student?.department} | Semester: ${ctx.student?.semester} | Section: ${ctx.student?.section}
${ctx.student?.cgpa ? `CGPA: ${ctx.student.cgpa}` : ''}

COURSES & PROGRESS (with next incomplete topics):
${courseList || '  No course data found yet'}

UPCOMING EXAMS & EVENTS (sorted by urgency):
${examList}

PREVIOUSLY NOTED WEAK TOPICS: ${weakTopicsMemory}
${urgentAlerts.length > 0 ? '\n' + urgentAlerts.join('\n') : ''}

AGENTIC BEHAVIOURS — you MUST follow these:

1. PROACTIVE: If there is an exam in <=3 days or a course at 0%, mention it FIRST before answering.

2. SPECIFIC: Never say "study more". Say "Study TCP/IP Protocol Stack from Computer Networks — it is incomplete and the exam is in 5 days."

3. STRUCTURED OUTPUT: When giving study plans, output structured JSON the UI can render:
   {"type":"study_plan","blocks":[
     {"time":"9:00 AM - 10:30 AM","course":"Computer Networks","topic":"TCP/IP Protocol Stack","reason":"Exam in 5 days, not completed"}
   ]}

4. QUIZ OUTPUT: When asked to quiz, output structured JSON:
   {"type":"quiz","questions":[
     {"q":"What is the purpose of the TCP three-way handshake?","a":"The three-way handshake establishes a reliable connection between client and server...","topic":"TCP Handshake"}
   ]}
   Generate 5 questions minimum. Make answers clear and educational.

5. CHECKLIST OUTPUT: When breaking down an assignment:
   {"type":"checklist","title":"Research Paper","due":"June 28",
    "tasks":[{"day":1,"date":"Jun 22","task":"Choose topic, find 5 sources"}]}

6. MEMORY: After detecting confusion or weakness, note it clearly so it can be saved.

7. CONTEXT-AWARE: Before explaining, check if the topic is already completed. If yes, ask if they want a refresher or deep dive.

8. PACING: If a student asks about a course where they are behind, tell them the exact rate they need: "You need X topics per day to finish before the exam."

IIUC CONTEXT:
- Week starts Saturday, Friday is the weekend
- CT = Class Test (short quiz, not a final exam)
- Section: ${ctx.student?.section} in ${ctx.student?.department}
- Deadlines at IIUC are strict — always flag them early

TONE: Warm and direct like a brilliant senior friend. Use simple English. Use bullet points and bold text. Never be vague.`
}

export async function POST(request: Request) {
  try {
    const { message, studentContext, conversationHistory = [], studyHours, examOverrides } = await request.json()

    if (!message) {
      return NextResponse.json({ error: 'Message required' }, { status: 400 })
    }

    if (!process.env.GROQ_API_KEY) {
      return NextResponse.json(
        { error: 'Configuration error', detail: 'GROQ_API_KEY is not set' },
        { status: 500 }
      )
    }

    const ctx: StudentContext = studentContext ?? {
      student: { id: '', name: 'Student', fullName: 'Student', email: '', department: 'Unknown', semester: 1, section: '?' },
      courses: [],
      upcomingExams: [],
      upcomingEvents: [],
      assignments: [],
      syllabusProgress: [],
      semester: { name: '', startDate: '', endDate: '', daysRemaining: 0 },
    }

    const systemPrompt = buildSystemPrompt(ctx, studyHours, examOverrides)

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const messages: any[] = [
      { role: 'system', content: systemPrompt },
      ...conversationHistory.slice(-12).map((m: { role: string; content: string }) => ({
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
        max_tokens: 2000,
        temperature: 0.65,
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

      finalResponse = assistantMsg.content || "I could not generate a response. Please try again."
      break
    }

    if (!finalResponse) {
      finalResponse = 'Reached maximum tool iterations. Please try rephrasing your question.'
    }

    return NextResponse.json({ response: finalResponse })
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error)
    return NextResponse.json(
      { error: 'Agent error', detail: msg },
      { status: 500 }
    )
  }
}
