import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'

export interface TopicItem {
  id: string
  title: string
  completed: boolean
  weekNumber: number
}

export interface CourseContext {
  id: string
  name: string
  code: string
  progressPercent: number
  totalTopics: number
  completedTopics: number
  topics: TopicItem[]
}

export interface UpcomingEvent {
  id: number
  date: string
  eventType: 'assignment' | 'ct' | 'exam' | 'event'
  description: string
  daysUntil: number
}

export interface AgentMemory {
  weakTopics: string[]
  strongTopics: string[]
  totalSessions: number
  studyPreferences: Record<string, unknown>
  lastActive: string | null
}

export interface StudentContext {
  student: {
    id: string
    fullName: string
    department: string
    semester: number
    section: string
    classId: number
  }
  semester: {
    name: string
    startDate: string
    endDate: string
    daysRemaining: number
  } | null
  courses: CourseContext[]
  upcomingEvents: UpcomingEvent[]
  agentMemory: AgentMemory | null
}

function daysBetween(a: Date, b: Date) {
  return Math.ceil((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24))
}

export async function getStudentContext(userId: string): Promise<StudentContext | null> {
  const supabase = createRouteHandlerClient({ cookies })

  // 1. Fetch profile
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single()

  if (profileError || !profile) return null

  // 2. Active semester
  const { data: semester } = await supabase
    .from('semesters')
    .select('*')
    .eq('is_active', true)
    .single()

  const today = new Date()

  const semesterShape = semester
    ? {
        name: semester.name,
        startDate: semester.start_date,
        endDate: semester.end_date,
        daysRemaining: daysBetween(today, new Date(semester.end_date)),
      }
    : null

  // 3. Courses for this dept + semester
  const { data: courses } = await supabase
    .from('courses')
    .select('*')
    .eq('department', profile.department)
    .eq('semester', profile.current_semester)

  // 4. Syllabus topics for each course
  // 5. User progress
  const { data: allProgress } = await supabase
    .from('user_progress')
    .select('*')
    .eq('user_id', userId)

  const courseIds = (courses ?? []).map((c: { id: string }) => c.id)

  const { data: allSyllabi } = await supabase
    .from('syllabi')
    .select('*')
    .in('course_id', courseIds.length > 0 ? courseIds : ['00000000-0000-0000-0000-000000000000'])
    .order('order_index', { ascending: true })

  const progressMap: Record<string, { completed_topics: string[]; progress_percentage: number }> = {}
  for (const p of allProgress ?? []) {
    progressMap[p.syllabus_id] = p
  }

  const shapedCourses: CourseContext[] = (courses ?? []).map((course: {
    id: string; name: string; code: string
  }) => {
    const topics = (allSyllabi ?? []).filter((s: { course_id: string }) => s.course_id === course.id)
    const totalTopics = topics.length
    let completedCount = 0
    const shapedTopics: TopicItem[] = topics.map((t: {
      id: string; title: string; week_number: number
    }) => {
      const prog = progressMap[t.id]
      const completed = !!(prog && prog.completed_topics && prog.completed_topics.includes(t.id))
      if (completed) completedCount++
      return {
        id: t.id,
        title: t.title,
        completed,
        weekNumber: t.week_number,
      }
    })
    // Aggregate progress: use the latest progress_percentage if available, else calculate
    const progPercent =
      totalTopics > 0
        ? Math.round((completedCount / totalTopics) * 100)
        : 0

    return {
      id: course.id,
      name: course.name,
      code: course.code,
      progressPercent: progPercent,
      totalTopics,
      completedTopics: completedCount,
      topics: shapedTopics,
    }
  })

  // 6. Upcoming calendar events (next 30 days, section-scoped)
  const todayStr = today.toISOString().split('T')[0]
  const futureDate = new Date(today)
  futureDate.setDate(today.getDate() + 30)
  const futureDateStr = futureDate.toISOString().split('T')[0]

  const { data: events } = await supabase
    .from('calendar_events')
    .select('*')
    .eq('section_id', profile.class_id)
    .gte('date', todayStr)
    .lte('date', futureDateStr)
    .order('date', { ascending: true })

  const upcomingEvents: UpcomingEvent[] = (events ?? []).map((e: {
    id: number; date: string; event_type: string; description: string
  }) => ({
    id: e.id,
    date: e.date,
    eventType: e.event_type as UpcomingEvent['eventType'],
    description: e.description,
    daysUntil: daysBetween(today, new Date(e.date)),
  }))

  // 7. Agent memory
  const { data: memory } = await supabase
    .from('agent_memory')
    .select('*')
    .eq('user_id', userId)
    .single()

  const agentMemory: AgentMemory | null = memory
    ? {
        weakTopics: memory.weak_topics ?? [],
        strongTopics: memory.strong_topics ?? [],
        totalSessions: memory.total_sessions ?? 0,
        studyPreferences: memory.study_preferences ?? {},
        lastActive: memory.last_active ?? null,
      }
    : null

  return {
    student: {
      id: userId,
      fullName: profile.full_name,
      department: profile.department,
      semester: profile.current_semester,
      section: profile.section,
      classId: profile.class_id,
    },
    semester: semesterShape,
    courses: shapedCourses,
    upcomingEvents,
    agentMemory,
  }
}
