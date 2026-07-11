import type { CourseProgress, UpcomingEvent } from '@/lib/framedit-api'
import { daysUntilDate } from '@/lib/utils'
import { mergeExamOverrides, type ExamOverride } from '@/lib/agent/merge-context'

export interface StudyBlock {
  startISO: string // e.g. "2026-06-24T09:00:00"
  endISO: string
  startLabel: string // e.g. "9:00 AM"
  endLabel: string
  courseCode: string
  courseName: string
  progressPercent: number
  subtopics: string[]
  reason: string
}

export interface DayPlan {
  date: string // YYYY-MM-DD
  weekday: string
  isToday: boolean
  blocks: StudyBlock[]
}

export interface CarryForward {
  courseCode: string
  courseName: string
  topic: string
  extraMins?: number
}

export interface ScheduleInput {
  courses: CourseProgress[]
  events: UpcomingEvent[]
  overrides?: ExamOverride[] | null
  studyHoursPerDay: number
  preferredStartTime: string // "HH:MM" 24h
  now?: Date
  /** Max distinct courses scheduled per day. */
  maxCoursesPerDay?: number
  /** Number of days to plan (default 7). */
  days?: number
  /** Yesterday's skipped/too-hard blocks to schedule FIRST on day 0. */
  carryForward?: CarryForward[]
}

const MINUTES_PER_DAY = 24 * 60

function parseHHMM(value: string | undefined, fallbackHour: number, fallbackMin: number): number {
  const [h, m] = (value ?? '').split(':').map(Number)
  const hour = Number.isFinite(h) ? h : fallbackHour
  const min = Number.isFinite(m) ? m : fallbackMin
  return hour * 60 + min
}

function minutesToLabel(totalMins: number): string {
  const h24 = Math.floor(totalMins / 60) % 24
  const m = totalMins % 60
  const period = h24 >= 12 ? 'PM' : 'AM'
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h12}:${String(m).padStart(2, '0')} ${period}`
}

function isoFor(dateStr: string, totalMins: number): string {
  const h = Math.floor(totalMins / 60)
  const m = totalMins % 60
  return `${dateStr}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`
}

/** Local YYYY-MM-DD for a Date offset by `dayOffset` days. */
function dateStrFor(base: Date, dayOffset: number): { dateStr: string; weekday: string } {
  const d = new Date(base)
  d.setDate(d.getDate() + dayOffset)
  const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const weekday = d.toLocaleDateString('en-US', { weekday: 'long' })
  return { dateStr, weekday }
}

/**
 * Build a deterministic N-day study plan.
 *
 * Ordering: incomplete courses ranked by nearest exam (using merged overrides),
 * then by lowest progress. Each day distributes `studyHoursPerDay` across the top
 * `maxCoursesPerDay` courses, laying blocks sequentially from `preferredStartTime`
 * with a 15-minute break between them. On day 0, blocks never start in the past.
 */
export function buildSevenDayPlan(input: ScheduleInput): DayPlan[] {
  const {
    courses,
    events,
    overrides,
    studyHoursPerDay,
    preferredStartTime,
    now = new Date(),
    maxCoursesPerDay = 3,
    days = 7,
    carryForward = [],
  } = input

  const mergedEvents = mergeExamOverrides(events ?? [], overrides, courses)
  const startMinDefault = parseHHMM(preferredStartTime, 9, 0)
  const studyMins = Math.max(15, Math.round((studyHoursPerDay || 1) * 60))

  // Rank incomplete courses by exam urgency, then progress.
  const ranked = (courses ?? [])
    .filter((c) => (c.progressPercent ?? 0) < 100)
    .map((c) => {
      const event = mergedEvents.find(
        (e) =>
          (e.eventType === 'exam' || e.eventType === 'ct') &&
          (e.description.toLowerCase().includes(c.code.toLowerCase()) ||
            e.description.toLowerCase().includes(c.name.toLowerCase().split(' ')[0]))
      )
      // Treat a PAST exam as "no exam" (999) so it doesn't force the course to
      // rank first with a negative "Exam in -1 days" reason.
      const daysUntilExam = event && daysUntilDate(event.date) >= 0 ? daysUntilDate(event.date) : 999
      return { course: c, daysUntilExam }
    })
    .sort((a, b) => a.daysUntilExam - b.daysUntilExam || (a.course.progressPercent ?? 0) - (b.course.progressPercent ?? 0))

  const topCourses = ranked.slice(0, Math.max(maxCoursesPerDay, 1))
  const nowMins = now.getHours() * 60 + now.getMinutes()

  const plan: DayPlan[] = []

  for (let dayOffset = 0; dayOffset < days; dayOffset++) {
    const { dateStr, weekday } = dateStrFor(now, dayOffset)
    const blocks: StudyBlock[] = []

    const perCourse = Math.floor(studyMins / Math.max(topCourses.length, 1))
    if (perCourse < 15 || topCourses.length === 0) {
      plan.push({ date: dateStr, weekday, isToday: dayOffset === 0, blocks })
      continue
    }

    // On today, don't schedule in the past: start at max(preferred, now rounded up to next 15).
    let cursor = startMinDefault
    if (dayOffset === 0 && nowMins > startMinDefault) {
      cursor = Math.ceil((nowMins + 5) / 15) * 15
    }

    // Day 0 only: schedule carried-forward (yesterday's skipped/too-hard) blocks
    // FIRST, before fresh topics. Too-hard items get extra time.
    if (dayOffset === 0 && carryForward.length > 0) {
      for (const cf of carryForward) {
        const len = perCourse + (cf.extraMins ?? 0)
        if (cursor + len > MINUTES_PER_DAY) break
        const start = cursor
        const end = cursor + len
        blocks.push({
          startISO: isoFor(dateStr, start),
          endISO: isoFor(dateStr, end),
          startLabel: minutesToLabel(start),
          endLabel: minutesToLabel(end),
          courseCode: cf.courseCode,
          courseName: cf.courseName,
          progressPercent: 0,
          subtopics: cf.topic ? [cf.topic] : [],
          reason: cf.extraMins
            ? 'Carried over from yesterday — extra time since it was tough'
            : 'Carried over from yesterday (skipped)',
        })
        cursor = end + 15
      }
    }

    for (const { course, daysUntilExam } of topCourses) {
      if (cursor + perCourse > MINUTES_PER_DAY) break // ran out of day
      const start = cursor
      const end = cursor + perCourse

      const subtopics = (course.topics ?? [])
        .filter((t) => !t.completed)
        .slice(0, 3)
        .map((t) => t.title)

      const reason =
        daysUntilExam <= 7 && daysUntilExam < 999
          ? `Exam in ${daysUntilExam} day${daysUntilExam === 1 ? '' : 's'} — ${course.progressPercent ?? 0}% done`
          : `${course.progressPercent ?? 0}% complete — keep momentum`

      blocks.push({
        startISO: isoFor(dateStr, start),
        endISO: isoFor(dateStr, end),
        startLabel: minutesToLabel(start),
        endLabel: minutesToLabel(end),
        courseCode: course.code,
        courseName: course.name,
        progressPercent: course.progressPercent ?? 0,
        subtopics,
        reason,
      })

      cursor = end + 15 // 15-min break
    }

    plan.push({ date: dateStr, weekday, isToday: dayOffset === 0, blocks })
  }

  return plan
}

/** Convenience: just today's blocks. */
export function buildTodayPlan(input: ScheduleInput): DayPlan {
  return buildSevenDayPlan({ ...input, days: 1 })[0]
}
