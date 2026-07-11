'use client'

import type { UpcomingEvent, CourseProgress } from '@/lib/framedit-api'

// ── Animated radar SVG ────────────────────────────────────────────────────────

function RadarPing({ color }: { color: string }) {
  return (
    <span className="relative flex h-2 w-2">
      <span
        className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75"
        style={{ backgroundColor: color }}
      />
      <span className="relative inline-flex rounded-full h-2 w-2" style={{ backgroundColor: color }} />
    </span>
  )
}

// ── Deadline card ─────────────────────────────────────────────────────────────

function DeadlineCard({ event, course }: { event: UpcomingEvent; course: CourseProgress | undefined }) {
  const urgent  = event.daysUntil <= 3
  const warning = event.daysUntil <= 5
  const pct     = course?.progressPercent ?? 0

  const palette = urgent
    ? { dot: '#F87171', bar: '#F87171', badge: 'rgba(248,113,113,0.15)', badgeText: '#FCA5A5', badgeBorder: 'rgba(248,113,113,0.3)', border: 'rgba(248,113,113,0.2)', dayColor: '#F87171', glow: 'rgba(248,113,113,0.12)' }
    : warning
    ? { dot: '#FBBF24', bar: '#FBBF24', badge: 'rgba(251,191,36,0.12)', badgeText: '#FCD34D', badgeBorder: 'rgba(251,191,36,0.3)', border: 'rgba(251,191,36,0.18)', dayColor: '#FBBF24', glow: 'rgba(251,191,36,0.08)' }
    : { dot: '#34D399', bar: '#34D399', badge: 'rgba(52,211,153,0.12)',  badgeText: '#6EE7B7', badgeBorder: 'rgba(52,211,153,0.3)',  border: 'rgba(52,211,153,0.18)',  dayColor: '#34D399', glow: 'rgba(52,211,153,0.08)'  }

  const dayLabel = event.daysUntil === 0 ? 'Today' : event.daysUntil === 1 ? 'Tomorrow' : `${event.daysUntil}d`

  const typeLabel =
    event.eventType === 'exam'       ? 'EXAM'
    : event.eventType === 'ct'       ? 'CT'
    : event.eventType === 'assignment' ? 'TASK'
    : 'EVENT'

  return (
    <div
      className="shrink-0 w-52 rounded-lg p-4 flex flex-col gap-3 relative overflow-hidden transition-all duration-300 hover:-translate-y-0.5"
      style={{
        background: 'var(--bg-card)',
        border: `1px solid ${palette.border}`,
        boxShadow: `0 4px 20px ${palette.glow}, inset 0 1px 0 rgba(255,255,255,0.05)`,
      }}
    >
      {/* Glow corner */}
      <div className="pointer-events-none absolute -top-4 -right-4 w-16 h-16 rounded-full opacity-20"
        style={{ background: palette.dot, filter: 'blur(16px)' }} aria-hidden="true" />

      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold leading-snug line-clamp-2 flex-1"
          style={{ color: 'var(--text-primary)' }}>
          {event.description}
        </p>
        <span
          className="shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded-md uppercase tracking-wide"
          style={{ background: palette.badge, color: palette.badgeText, border: `1px solid ${palette.badgeBorder}` }}
        >
          {typeLabel}
        </span>
      </div>

      {/* Date row */}
      <div className="flex items-center justify-between">
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          {new Date(event.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
        </p>
        <div className="flex items-center gap-1.5">
          <RadarPing color={palette.dot} />
          <p className="text-xs font-bold" style={{ color: palette.dayColor }}>{dayLabel}</p>
        </div>
      </div>

      {/* Progress */}
      {course && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] truncate flex-1" style={{ color: 'var(--text-muted)' }}>{course.code}</p>
            <p className="text-[11px] shrink-0 ml-1 font-semibold" style={{ color: palette.dayColor }}>{pct}%</p>
          </div>
          <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.06)' }}>
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${palette.bar}, ${palette.dot}cc)` }}
            />
          </div>
        </div>
      )}
    </div>
  )
}

// ── Radar section ─────────────────────────────────────────────────────────────

export function DeadlineRadar({ events, courses }: { events: UpcomingEvent[]; courses: CourseProgress[] }) {
  const sorted = [...events]
    // Drop holidays and PAST events (no "-1d" rows).
    .filter((e) => e.eventType !== 'holiday' && e.daysUntil >= 0)
    .sort((a, b) => a.daysUntil - b.daysUntil)
    .slice(0, 10)

  if (sorted.length === 0) return null

  function findCourse(event: UpcomingEvent): CourseProgress | undefined {
    const desc = event.description.toLowerCase()
    return courses.find(
      (c) => desc.includes(c.code.toLowerCase()) || desc.includes(c.name.toLowerCase().split(' ')[0])
    )
  }

  return (
    <section>
      <div className="flex items-center gap-2 mb-3">
        {/* Animated radar icon */}
        <div className="relative w-5 h-5 flex items-center justify-center">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <circle cx="7" cy="7" r="6" stroke="#7C5CFC" strokeWidth="1.2" opacity="0.4" />
            <circle cx="7" cy="7" r="3.5" stroke="#7C5CFC" strokeWidth="1.2" opacity="0.6" />
            <circle cx="7" cy="7" r="1.5" fill="#7C5CFC" />
            <line x1="7" y1="7" x2="11" y2="3.5" stroke="#7C5CFC" strokeWidth="1.2" strokeLinecap="round"
              style={{ transformOrigin: '7px 7px', animation: 'spin-slow 3s linear infinite' }} />
          </svg>
        </div>
        <h2 className="text-sm font-bold tracking-tight" style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-display)' }}>
          Deadline Radar
        </h2>
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
          style={{ background: 'rgba(124,92,252,0.12)', color: '#A78BFA', border: '1px solid rgba(124,92,252,0.2)' }}>
          {sorted.length} upcoming
        </span>
      </div>
      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
        {sorted.map((event) => (
          <DeadlineCard key={event.id} event={event} course={findCourse(event)} />
        ))}
      </div>
    </section>
  )
}
