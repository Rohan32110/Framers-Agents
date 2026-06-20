import type { StudentContext } from './context'

export const agentTools = [
  {
    type: 'function' as const,
    function: {
      name: 'get_student_context',
      description:
        "Get the student's full academic context including courses, progress, upcoming exams and deadlines",
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'get_upcoming_exams',
      description:
        'Get all upcoming exams, CTs, and assignment deadlines in the next N days',
      parameters: {
        type: 'object',
        properties: {
          days: {
            type: 'number',
            description: 'How many days ahead to look, default 14',
          },
        },
        required: [],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'get_weak_topics',
      description:
        "Get the topics the student has not completed or previously struggled with",
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'generate_practice_questions',
      description:
        "Generate practice questions for a specific course or topic from the student's syllabus",
      parameters: {
        type: 'object',
        properties: {
          courseId: { type: 'string', description: 'The course ID' },
          topicTitle: {
            type: 'string',
            description: 'Specific topic to generate questions for',
          },
          count: {
            type: 'number',
            description: 'Number of questions, default 5',
          },
        },
        required: ['courseId'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'build_study_plan',
      description:
        "Build a personalized study plan for today or this week based on the student's schedule and weak areas",
      parameters: {
        type: 'object',
        properties: {
          timeframe: {
            type: 'string',
            enum: ['today', 'week'],
            description: 'Plan for today or the full week',
          },
        },
        required: ['timeframe'],
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'update_memory',
      description:
        "Update the agent's memory about this student — record weak topics, confusions, or preferences",
      parameters: {
        type: 'object',
        properties: {
          weakTopics: {
            type: 'array',
            items: { type: 'string' },
            description: 'Topic IDs the student is weak in',
          },
          confusion: {
            type: 'string',
            description: 'Something the student found confusing',
          },
          preference: {
            type: 'object',
            description: 'A study preference to remember',
          },
        },
        required: [],
      },
    },
  },
]

export interface ToolArgs {
  days?: number
  courseId?: string
  topicTitle?: string
  count?: number
  timeframe?: 'today' | 'week'
  weakTopics?: string[]
  confusion?: string
  preference?: Record<string, unknown>
}

export function executeToolCall(
  toolName: string,
  args: ToolArgs,
  ctx: StudentContext
): unknown {
  switch (toolName) {
    case 'get_student_context': {
      return {
        student: ctx.student,
        semester: ctx.semester,
        courses: ctx.courses.map((c) => ({
          id: c.id,
          name: c.name,
          code: c.code,
          progressPercent: c.progressPercent,
          totalTopics: c.totalTopics,
          completedTopics: c.completedTopics,
        })),
        upcomingEvents: ctx.upcomingEvents,
        agentMemory: ctx.agentMemory,
      }
    }

    case 'get_upcoming_exams': {
      const days = args.days ?? 14
      return ctx.upcomingEvents.filter(
        (e) =>
          e.daysUntil <= days &&
          (e.eventType === 'exam' || e.eventType === 'ct' || e.eventType === 'assignment')
      )
    }

    case 'get_weak_topics': {
      const weak = ctx.agentMemory?.weakTopics ?? []
      const incomplete = ctx.courses.flatMap((c) =>
        c.topics
          .filter((t) => !t.completed)
          .map((t) => ({ courseCode: c.code, courseName: c.name, topicId: t.id, title: t.title }))
      )
      return { memoryWeakTopics: weak, incompleteTopics: incomplete }
    }

    case 'generate_practice_questions': {
      const course = ctx.courses.find((c) => c.id === args.courseId)
      if (!course) return { error: 'Course not found' }
      const count = args.count ?? 5
      const topics = args.topicTitle
        ? course.topics.filter((t) =>
            t.title.toLowerCase().includes(args.topicTitle!.toLowerCase())
          )
        : course.topics.filter((t) => !t.completed).slice(0, 3)

      if (topics.length === 0) return { error: 'No matching topics found' }

      return {
        courseCode: course.code,
        courseName: course.name,
        topics: topics.map((t) => t.title),
        requestedCount: count,
        instruction:
          `Generate ${count} practice questions covering these topics from ${course.code}: ` +
          topics.map((t) => t.title).join(', ') +
          '. Mix MCQ and short-answer formats. Base questions only on what a ${course.code} syllabus would cover.',
      }
    }

    case 'build_study_plan': {
      const { timeframe } = args
      const urgentEvents = ctx.upcomingEvents.filter((e) => e.daysUntil <= (timeframe === 'today' ? 3 : 7))
      const weakCourses = ctx.courses
        .filter((c) => c.progressPercent < 40)
        .sort((a, b) => a.progressPercent - b.progressPercent)

      return {
        timeframe,
        urgentEvents,
        coursesToFocus: weakCourses.map((c) => ({
          code: c.code,
          name: c.name,
          progressPercent: c.progressPercent,
          nextTopics: c.topics.filter((t) => !t.completed).slice(0, 3),
        })),
        daysRemaining: ctx.semester?.daysRemaining ?? null,
      }
    }

    case 'update_memory': {
      // Memory update is handled asynchronously by the API route after the loop
      return {
        recorded: true,
        weakTopics: args.weakTopics ?? [],
        confusion: args.confusion ?? null,
        preference: args.preference ?? null,
      }
    }

    default:
      return { error: `Unknown tool: ${toolName}` }
  }
}
