export interface CourseProgress {
  id: string
  code: string
  name: string
  teacher: string
  credits: number
  progressPercent: number
  completedTopics: number
  totalTopics: number
  topics: Array<{ id: string; title: string; completed: boolean }>
}

export interface UpcomingEvent {
  id: string
  date: string
  eventType: 'exam' | 'ct' | 'assignment' | 'holiday'
  description: string
  daysUntil: number
}

export interface StudentContext {
  student: {
    id: string
    name: string
    fullName: string
    email: string
    department: string
    semester: number
    section: string
    cgpa?: number
  }
  semester: {
    name: string
    startDate: string
    endDate: string
    daysRemaining: number
  }
  courses: CourseProgress[]
  upcomingEvents: UpcomingEvent[]
  // Legacy fields kept for backwards compatibility
  upcomingExams: Array<{ course: string; date: string; topics: string[] }>
  assignments: Array<{ course: string; title: string; dueDate: string; submitted: boolean }>
  syllabusProgress: Array<{ course: string; completed: number; total: number }>
  agentMemory?: {
    weakTopics?: string[]
    studyGoals?: string
    lastSeen?: string
    notes?: string
  }
}

export async function fetchStudentContext(
  accessToken: string
): Promise<StudentContext | null> {
  try {
    console.log('[v0] Token being sent:', accessToken.substring(0, 20) + '...')
    // Call our server-side proxy to avoid CORS — framedit.tech redirects preflight requests
    const res = await fetch('/api/proxy/student-context', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: 'no-store',
    })

    console.log('[v0] Proxy response status:', res.status)
    const responseText = await res.clone().text()
    console.log('[v0] Proxy response body:', responseText)

    if (!res.ok) return null

    const data = JSON.parse(responseText)
    if (data?.student && !data.student.fullName && data.student.name) {
      data.student.fullName = data.student.name
    }
    return data as StudentContext
  } catch (err) {
    console.log('[v0] fetchStudentContext error:', err)
    return null
  }
}
