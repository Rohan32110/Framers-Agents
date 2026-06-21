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
    ? 'border-red-500/30 bg-red-500/8'
    : warning
    ? 'border-amber-500/30 bg-amber-500/8'
    : 'border-emerald-500/20 bg-emerald-500/5'

  const badgeClass = urgent
    ? 'bg-red-500/20 text-red-400'
    : warning
    ? 'bg-amber-500/20 text-amber-400'
    : 'bg-emerald-500/15 text-emerald-400'

  const barColor = urgent ? '#EF4444' : warning ? '#F59E0B' : '#10B981'

  const dayLabel =
    event.daysUntil === 0
      ? 'Today'
      : event.daysUntil === 1
      ? 'Tomorrow'
      : `${event.daysUntil}d`

  const typeLabel =
    event.eventType === 'exam'
      ? 'EXAM'
      : event.eventType === 'ct'
      ? 'CT'
      : event.eventType === 'assignment'
      ? 'ASSIGNMENT'
      : 'EVENT'

  return (
    <div className={`shrink-0 w-52 rounded-2xl border p-4 flex flex-col gap-3 ${cardClass}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-white text-sm font-semibold leading-snug line-clamp-2 flex-1">
          {event.description}
        </p>
        <span className={`shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${badgeClass}`}>
          {typeLabel}
        </span>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-[#8B8BA0] text-xs">
          {new Date(event.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
        </p>
        <p className={`text-xs font-bold ${urgent ? 'text-red-400' : warning ? 'text-amber-400' : 'text-emerald-400'}`}>
          {dayLabel}
        </p>
      </div>

      {course && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <p className="text-[#8B8BA0] text-[11px] truncate flex-1">{course.code}</p>
            <p className="text-[11px] text-[#8B8BA0] shrink-0 ml-1">{pct}% done</p>
          </div>
          <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{ width: `${pct}%`, backgroundColor: barColor }}
            />
          </div>
        </div>
      )}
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
      <h2 className="text-white font-semibold text-base mb-4">Deadline Radar</h2>
      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
        {sorted.map((event) => (
          <DeadlineCard key={event.id} event={event} course={findCourse(event)} />
        ))}
      </div>
    </section>
  )
}
