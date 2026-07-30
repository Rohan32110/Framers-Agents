/**
 * Shared agent loop — the single "brain" used by both the interactive chat
 * route and the autonomous crons (morning briefing, watchdog).
 *
 * It owns:
 *   - the READ tools (inspect the student's state), and
 *   - a runAgentLoop() that runs the perceive→reason→act→observe cycle,
 *     dispatching read-tools here and write-tools to lib/agent/actions.ts.
 *
 * Giving the autonomous crons this same loop (with tools + the ability to act)
 * is what turns them from deterministic pipelines into real agents.
 */

import type Groq from 'groq-sdk'
import type { StudentContext, UpcomingEvent } from '@/lib/framedit-api'
import { groqWithFallback } from '@/lib/groq'
import { daysUntilDate } from '@/lib/utils'
import { mergeExamOverrides, type ExamOverride } from '@/lib/agent/merge-context'
import {
  actionTools,
  executeAction,
  isActionTool,
  type ActionArgs,
  type ActionContext,
} from '@/lib/agent/actions'

function eventsOf(ctx: StudentContext, overrides?: ExamOverride[]): UpcomingEvent[] {
  const base = (ctx.upcomingExams as unknown as UpcomingEvent[]) ?? ctx.upcomingEvents ?? []
  return mergeExamOverrides(base, overrides, ctx.courses)
}

/** The read-only tools the agent uses to inspect a student's academic state. */
export const readTools: Groq.Chat.Completions.ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'get_upcoming_exams',
      description: 'List upcoming exams and CTs from student context',
      parameters: {
        type: 'object',
        properties: { days: { type: 'number', description: 'Days ahead to look, default 14' } },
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
        properties: { timeframe: { type: 'string', enum: ['today', 'week'] } },
        required: ['timeframe'],
      },
    },
  },
]

type ReadToolArgs = {
  days?: number
  courseName?: string
  topic?: string
  count?: number
  timeframe?: string
}

/** Execute a read-tool against the student context. Pure — no side effects. */
export function executeReadTool(
  name: string,
  args: ReadToolArgs,
  ctx: StudentContext,
  overrides?: ExamOverride[]
): unknown {
  switch (name) {
    case 'get_upcoming_exams': {
      const days = args.days || 14
      return eventsOf(ctx, overrides)
        .filter((e) => e.eventType === 'exam' || e.eventType === 'ct')
        .filter((e) => daysUntilDate(e.date) <= days)
        .map((e) => ({
          course:
            (e as { course?: string }).course ?? (e as { description?: string }).description ?? '',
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
      const course = ctx.courses?.find((c) =>
        c.name?.toLowerCase().includes(courseName.toLowerCase())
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
        // Only future exams. A past exam must never drive a plan (it showed up
        // as "in -29 days" and skewed the watchdog's urgency ranking).
        .filter((e) => daysUntilDate(e.date) >= 0 && daysUntilDate(e.date) <= 7)
        .sort((a, b) => daysUntilDate(a.date) - daysUntilDate(b.date))
      const weakCourses = (ctx.courses ?? [])
        .filter((c) => c.totalTopics > 0 && (c.progressPercent ?? 0) < 70)
        .sort((a, b) => (a.progressPercent ?? 0) - (b.progressPercent ?? 0))
        .map((c) => ({
          name: c.name,
          code: c.code,
          pct: c.progressPercent ?? 0,
          nextTopics: (c.topics ?? [])
            .filter((t) => !t.completed)
            .slice(0, 3)
            .map((t) => t.title),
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
      return { error: `Unknown read-tool: ${name}` }
  }
}

export interface RunAgentLoopOptions {
  /** System prompt establishing the agent's role and the student's data. */
  systemPrompt: string
  /** Prior turns (chat) — omit for autonomous runs. */
  history?: { role: string; content: string }[]
  /** The user/instruction for this turn. */
  userMessage: string
  /** Student context for read-tools. */
  ctx: StudentContext
  /** Exam overrides merged into event lookups. */
  examOverrides?: ExamOverride[]
  /**
   * When provided, the agent's write-tools ("hands") are enabled and dispatched
   * with this context. Omit to run read-only.
   */
  actionCtx?: ActionContext | null
  maxIterations?: number
  maxTokens?: number
  temperature?: number
  model?: string
}

export interface RunAgentLoopResult {
  text: string
  iterations: number
  /** Names of write-tools the agent actually invoked this run. */
  actionsTaken: string[]
}

/**
 * Run the agent loop: the model reasons, calls read/write tools, observes
 * results, and repeats until it produces a final text answer or hits the cap.
 */
export async function runAgentLoop(opts: RunAgentLoopOptions): Promise<RunAgentLoopResult> {
  const {
    systemPrompt,
    history = [],
    userMessage,
    ctx,
    examOverrides,
    actionCtx = null,
    maxIterations = 6,
    maxTokens = 2000,
    temperature = 0.6,
    model,
  } = opts

  const tools = actionCtx ? [...readTools, ...actionTools] : readTools

  const messages: Groq.Chat.Completions.ChatCompletionMessageParam[] = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-12).map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    })),
    { role: 'user', content: userMessage },
  ]

  const actionsTaken: string[] = []
  let text = ''
  let iterations = 0

  while (iterations < maxIterations) {
    iterations++

    const completion = await groqWithFallback({
      messages,
      tools,
      tool_choice: 'auto',
      max_tokens: maxTokens,
      temperature,
      ...(model ? { model } : {}),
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
            const failed = result && typeof result === 'object' && 'error' in result
            if (!failed) actionsTaken.push(toolCall.function.name)
          } else {
            result = executeReadTool(toolCall.function.name, args as ReadToolArgs, ctx, examOverrides)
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

    text = assistantMsg.content || ''
    break
  }

  return { text, iterations, actionsTaken }
}

/**
 * Reflection pass: critique a freshly-built study_plan and return a corrected
 * version. This is what separates a one-shot generation from an agent — the
 * model reviews its own output against hard constraints (urgent exams first,
 * no time conflicts, real topic names, nothing scheduled in the past) and fixes
 * mistakes before the plan reaches the student.
 *
 * `planJson` must be the raw {"type":"study_plan",...} object the agent emitted.
 * Returns the corrected plan JSON string, or the original if reflection fails.
 */
export async function reflectOnPlan(
  planJson: string,
  ctx: StudentContext,
  overrides: ExamOverride[] | undefined,
  now: { full: string }
): Promise<string> {
  const urgent = eventsOf(ctx, overrides)
    .filter((e) => daysUntilDate(e.date) <= 10)
    .sort((a, b) => daysUntilDate(a.date) - daysUntilDate(b.date))
    .map((e) => `${(e as { description?: string }).description ?? ''} in ${daysUntilDate(e.date)} days`)
    .join('; ')

  try {
    const completion = await groqWithFallback({
      messages: [
        {
          role: 'system',
          content: `You are a strict study-plan reviewer. It is ${now.full}. You are given a study plan as JSON. Check it against these rules:
- The most urgent exam/CT must be addressed FIRST. Urgent items: ${urgent || 'none'}.
- No two blocks may overlap in time.
- No block may be scheduled earlier than the current time today.
- Topics must be specific real topic names, not generic ("study", "revision").
Return ONLY the corrected plan as the SAME JSON shape ({"type":"study_plan","blocks":[...]}). If it is already correct, return it unchanged. Output JSON only — no prose.`,
        },
        { role: 'user', content: planJson },
      ],
      max_tokens: 1200,
      temperature: 0.2,
    })
    const reviewed = completion.choices[0]?.message?.content?.trim()
    if (reviewed && reviewed.includes('"study_plan"')) return reviewed
    return planJson
  } catch {
    return planJson
  }
}

/** Extract the first {"type":"study_plan",...} JSON object from agent text. */
export function extractStudyPlan(text: string): { json: string; start: number; end: number } | null {
  const marker = text.indexOf('"study_plan"')
  if (marker === -1) return null
  // Walk back to the opening brace, then balance braces forward.
  const start = text.lastIndexOf('{', marker)
  if (start === -1) return null
  let depth = 0
  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') depth++
    else if (text[i] === '}') {
      depth--
      if (depth === 0) return { json: text.slice(start, i + 1), start, end: i + 1 }
    }
  }
  return null
}
