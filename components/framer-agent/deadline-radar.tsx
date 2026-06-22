'use client'

import type { UpcomingEvent, CourseProgress } from '@/lib/framedit-api'

interface DeadlineRadarProps {
  events: UpcomingEvent[]
  courses: CourseProgress[]
}

function DeadlineCard({
  event,
  course,
}: {
  event: UpcomingEvent
  course: CourseProgress | undefined
}) {
  const urgent = event.daysUntil <= 3
  const warning = event.daysUntil <= 5
  const pct = course?.progressPercent ?? 0

  const cardClass = urgent
    ? 'border-red-200 bg-white'
    : warning
    ? 'border-amber-200 bg-white'
    : 'border-emerald-200 bg-white'

  const dotColor = urgent ? 'bg-red-500' : warning ? 'bg-amber-500' : 'bg-emerald-500'

  const badgeClass = urgent
    ? 'bg-red-100 text-red-700'
    : warning
    ? 'bg-amber-100 text-amber-700'
    : 'bg-emerald-100 text-emerald-700'

  const barColor = urgent ? '#EF4444' : warning ? '#F59E0B' : '#10B981'
  const dayTextColor = urgent ? 'text-red-600' : warning ? 'text-amber-600' : 'text-emerald-600'

  const dayLabel =
    event.daysUntil === 0 ? 'Today' : event.daysUntil === 1 ? 'Tomorrow' : `${event.daysUntil}d`

  const typeLabel =
    event.eventType === 'exam' ? 'EXAM'
    : event.eventType === 'ct' ? 'CT'
    : event.eventType === 'assignment' ? 'TASK'
    : 'EVENT'

  return (
    <div className={`shrink-0 w-52 rounded-2xl border p-4 flex flex-col gap-3 card-shadow ${cardClass}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-foreground text-sm font-semibold leading-snug line-clamp-2 flex-1">
          {event.description}
        </p>
        <span className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${badgeClass}`}>
          {typeLabel}
        </span>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-xs">
          {new Date(event.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
        </p>
        <p className={`text-xs font-bold ${dayTextColor}`}>{dayLabel}</p>
      </div>

      {course && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <p className="text-muted-foreground text-[11px] truncate flex-1">{course.code}</p>
            <p className="text-[11px] text-muted-foreground shrink-0 ml-1">{pct}%</p>
          </div>
          <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{ width: `${pct}%`, backgroundColor: barColor }}
            />
          </div>
        </div>
      )}

      <div className={`w-2 h-2 rounded-full ${dotColor} absolute`} aria-hidden="true" style={{ display: 'none' }} />
    </div>
  )
}

export function DeadlineRadar({ events, courses }: DeadlineRadarProps) {
  const sorted = [...events]
    .filter((e) => e.eventType !== 'holiday')
    .sort((a, b) => a.daysUntil - b.daysUntil)
    .slice(0, 10)

  if (sorted.length === 0) return null

  function findCourse(event: UpcomingEvent): CourseProgress | undefined {
    const desc = event.description.toLowerCase()
    return courses.find(
      (c) =>
        desc.includes(c.code.toLowerCase()) ||
        desc.includes(c.name.toLowerCase().split(' ')[0])
    )
  }

  return (
    <section>
      <h2 className="text-foreground font-semibold text-base mb-4">Deadline Radar</h2>
      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
        {sorted.map((event) => (
          <DeadlineCard key={event.id} event={event} course={findCourse(event)} />
        ))}
      </div>
    </section>
  )
}
