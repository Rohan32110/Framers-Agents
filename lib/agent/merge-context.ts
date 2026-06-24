import type { CourseProgress, UpcomingEvent } from '@/lib/framedit-api'
import { daysUntilDate } from '@/lib/utils'

export interface ExamOverride {
  courseCode: string
  date: string
}

/**
 * Merge manually-entered exam date overrides into the live event list.
 *
 * For each override we add (or replace) an `exam` event for the matching course.
 * Matching is by course code (case-insensitive). If an existing exam/ct event for
 * that course is already present, it is replaced by the override so the agent and
 * scheduler see a single authoritative date.
 */
export function mergeExamOverrides(
  events: UpcomingEvent[],
  overrides: ExamOverride[] | undefined | null,
  courses: CourseProgress[] | undefined | null
): UpcomingEvent[] {
  if (!overrides || overrides.length === 0) return [...(events ?? [])]

  const courseList = courses ?? []
  const result = [...(events ?? [])]

  for (const ov of overrides) {
    if (!ov?.courseCode || !ov?.date) continue
    const code = ov.courseCode.toLowerCase()
    const course = courseList.find((c) => c.code.toLowerCase() === code)
    const courseName = course?.name ?? ov.courseCode

    // Drop any existing exam/ct event that clearly belongs to this course.
    for (let i = result.length - 1; i >= 0; i--) {
      const e = result[i]
      if (e.eventType !== 'exam' && e.eventType !== 'ct') continue
      const desc = e.description.toLowerCase()
      if (desc.includes(code) || (course && desc.includes(course.name.toLowerCase().split(' ')[0]))) {
        result.splice(i, 1)
      }
    }

    result.push({
      id: `override-${ov.courseCode}`,
      date: ov.date,
      eventType: 'exam',
      description: `${courseName} (${ov.courseCode}) Exam`,
      daysUntil: daysUntilDate(ov.date),
    })
  }

  return result
}

/**
 * Current date/time context for prompt injection, in a fixed timezone.
 * IIUC operates on Asia/Dhaka; the week starts Saturday with Friday as weekend.
 */
export function buildNowContext(tz = 'Asia/Dhaka'): {
  isoDate: string
  localTime: string
  weekday: string
  full: string
} {
  const now = new Date()
  const isoDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now) // YYYY-MM-DD

  const localTime = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(now)

  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'long',
  }).format(now)

  return {
    isoDate,
    localTime,
    weekday,
    full: `${weekday}, ${isoDate} at ${localTime} (Asia/Dhaka)`,
  }
}
