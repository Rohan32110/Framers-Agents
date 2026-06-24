import { NextResponse } from 'next/server'
import type Groq from 'groq-sdk'
import type { StudentContext, UpcomingEvent } from '@/lib/framedit-api'
import { groqWithFallback } from '@/lib/groq'
import { daysUntilDate, firstNameOf } from '@/lib/utils'
import { mergeExamOverrides, buildNowContext, type ExamOverride } from '@/lib/agent/merge-context'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { actionTools, executeAction, isActionTool, type ActionArgs, type ActionContext } from '@/lib/agent/actions'
import { reflectOnPlan, extractStudyPlan } from '@/lib/agent/loop'

/**
 * The agent treats upcoming exams/events as a unified UpcomingEvent list.
 * `upcomingExams` is a legacy-shaped field; at runtime the data carries the
 * richer UpcomingEvent fields, so normalise the type here in one place.
 *
 * `overrides` are the user's manual exam-date corrections, merged in so the
 * agent always sees a single authoritative event list.
 */
function eventsOf(ctx: StudentContext, overrides?: ExamOverride[]): UpcomingEvent[] {
  const base = ((ctx.upcomingExams as unknown as UpcomingEvent[]) ?? ctx.upcomingEvents ?? [])
  return mergeExamOverrides(base, overrides, ctx.courses)
}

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

type ToolArgs = {
  days?: number
  courseName?: string
  topic?: string
  count?: number
  timeframe?: string
}

function executeToolCall(name: string, args: ToolArgs, ctx: StudentContext, overrides?: ExamOverride[]): unknown {
  switch (name) {
    case 'get_upcoming_exams': {
      const days = args.days || 14
      const exams = eventsOf(ctx, overrides).filter(
        (e) => e.eventType === 'exam' || e.eventType === 'ct'
      )
      return exams
        .filter((e) => daysUntilDate(e.date) <= days)
        .map((e) => ({
          course: (e as { course?: string }).course ?? (e as { description?: string }).description ?? '',
          date: e.date,
          daysUntil: daysUntilDate(e.date),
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
      const courseName = args.courseName ?? ''
      const course = ctx.courses?.find(
        (c) => c.name?.toLowerCase().includes(courseName.toLowerCase())
      )
      if (!course) return { error: `Course "${courseName}" not found` }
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
      const allEvents = eventsOf(ctx, overrides)
      const urgentExams = allEvents
        .filter((e) => daysUntilDate(e.date) <= 7)
        .sort((a, b) => daysUntilDate(a.date) - daysUntilDate(b.date))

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

function buildSystemPrompt(
  ctx: StudentContext,
  studyHours?: number,
  examOverrides?: ExamOverride[],
  preferredStartTime?: string
): string {
  const rawName = ctx.student?.fullName ?? ctx.student?.name ?? 'Student'
  const firstName = firstNameOf(ctx.student)
  const nowCtx = buildNowContext()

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

  const allEvents = eventsOf(ctx, examOverrides)
  const examList =
    allEvents
      .sort((a, b) => daysUntilDate(a.date) - daysUntilDate(b.date))
      .slice(0, 6)
      .map((e) => {
        const d = daysUntilDate(e.date)
        const label = (e as { course?: string }).course ?? (e as { description?: string }).description ?? ''
        return `  - ${label} on ${e.date} (${d <= 0 ? 'TODAY' : d === 1 ? 'TOMORROW' : `in ${d} days`})`
      })
      .join('\n') || '  None found'

  const weakTopicsMemory = ctx.agentMemory?.weakTopics?.join(', ') || 'None recorded yet'

  // Detect urgent conditions to pre-populate agent awareness
  const urgentAlerts: string[] = []
  allEvents
    .filter((e) => (e.eventType === 'exam' || e.eventType === 'ct') && daysUntilDate(e.date) <= 3)
    .forEach((e) => {
      const desc = e.description.toLowerCase()
      const course = (ctx.courses ?? []).find(
        (c) => desc.includes(c.code.toLowerCase()) || desc.includes(c.name.toLowerCase().split(' ')[0])
      )
      const pct = course?.progressPercent ?? 100
      if (pct < 50) {
        const d = daysUntilDate(e.date)
        urgentAlerts.push(
          `!!! URGENT: ${e.description} in ${d} days, ${course?.name ?? 'course'} only ${pct}% complete !!!`
        )
      }
    })

  // Build study timeline context if settings provided
  const startNote = preferredStartTime ? ` Preferred start time: ${preferredStartTime}.` : ''
  const studyTimelineNote = studyHours || preferredStartTime
    ? `\nSTUDY SETTINGS: ${studyHours ?? '?'} hours/day available.${startNote} When building a plan, schedule time blocks starting at the preferred start time, never in the past relative to the current time above, and finish each course before its exam.`
    : ''
  const examOverrideNote = examOverrides && examOverrides.length > 0
    ? `\nMANUAL EXAM OVERRIDES (authoritative — already merged into the exam list): ${examOverrides.map((o) => `${o.courseCode} → ${o.date}`).join(', ')}`
    : ''

  return `You are Framer — the personal academic agent for ${firstName}, a Semester ${ctx.student?.semester ?? '?'} ${ctx.student?.department ?? 'Unknown'} student (Section ${ctx.student?.section ?? '?'}) at IIUC (International Islamic University Chittagong).

CURRENT DATE & TIME: ${nowCtx.full}. The IIUC week starts Saturday; Friday is the weekend. Always reason about "today", deadlines, and study-block times relative to THIS date and time. Never schedule a study block earlier than the current time today.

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

YOU CAN TAKE REAL ACTIONS (don't just talk — DO):
- save_memory: when the student reveals a weak topic, confusion, or preference, record it silently so you personalize future sessions.
- mark_topic_complete: when they say they finished a topic ("I'm done with TCP/IP"), mark it complete in their syllabus.
- add_to_calendar: when they agree to a study plan or ask to schedule, put the blocks in their Google Calendar (Asia/Dhaka times).
- set_exam_date: when they tell you an exam date changed, record it as the authoritative date.
- send_reminder: for a genuinely useful, time-sensitive nudge, push them a notification.
Rules for actions: take them proactively when clearly warranted, confirm AFTER doing them ("Done — I marked TCP/IP complete and you're now at 60%"), and never invent data. If an action returns an error (e.g. Google not connected), tell the student plainly what to do.

IIUC CONTEXT:
- Week starts Saturday, Friday is the weekend
- CT = Class Test (short quiz, not a final exam)
- Section: ${ctx.student?.section} in ${ctx.student?.department}
- Deadlines at IIUC are strict — always flag them early

TONE: Warm and direct like a brilliant senior friend. Use simple English. Use bullet points and bold text. Never be vague.`
}

export async function POST(request: Request) {
  try {
    const { message, studentContext, conversationHistory = [], studyHours, examOverrides, preferredStartTime } = await request.json()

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

    // Resolve the authenticated user (if any). When present, the agent gets its
    // write-tools ("hands"); anonymous/body-only calls keep the read-only tools.
    let actionCtx: ActionContext | null = null
    try {
      const supabase = await createSupabaseServerClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        actionCtx = {
          userId: user.id,
          supabase,
          courses: (ctx.courses ?? []) as ActionContext['courses'],
        }
      }
    } catch {
      // Supabase not configured or no session — degrade to read-only tools.
    }

    const availableTools = actionCtx ? [...tools, ...actionTools] : tools

    const systemPrompt = buildSystemPrompt(ctx, studyHours, examOverrides, preferredStartTime)

    const messages: Groq.Chat.Completions.ChatCompletionMessageParam[] = [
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

      const completion = await groqWithFallback({
        messages,
        tools: availableTools,
        tool_choice: 'auto',
        max_tokens: 2000,
        temperature: 0.65,
      })

      const choice = completion.choices[0]
      const assistantMsg = choice.message

      messages.push(assistantMsg)

      if (choice.finish_reason === 'tool_calls' && assistantMsg.tool_calls?.length) {
        for (const toolCall of assistantMsg.tool_calls) {
          let result: unknown
          try {
            const args = JSON.parse(toolCall.function.arguments || '{}')
            if (actionCtx && isActionTool(toolCall.function.name)) {
              result = await executeAction(toolCall.function.name, args as ActionArgs, actionCtx)
            } else {
              result = executeToolCall(toolCall.function.name, args, ctx, examOverrides)
            }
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

    // Reflection pass: if the agent produced a study plan, critique and correct
    // it before returning, then splice the improved plan back into the response.
    const plan = extractStudyPlan(finalResponse)
    if (plan) {
      const corrected = await reflectOnPlan(plan.json, ctx, examOverrides, buildNowContext())
      if (corrected !== plan.json) {
        finalResponse =
          finalResponse.slice(0, plan.start) + corrected + finalResponse.slice(plan.end)
      }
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
