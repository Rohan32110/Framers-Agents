'use client'

import { useEffect, useState, useCallback } from 'react'
import { Sparkles, RefreshCw, AlertCircle } from 'lucide-react'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import type { CourseProgress, UpcomingEvent } from '@/lib/framedit-api'
import ReactMarkdown from 'react-markdown'

// ── helpers ───────────────────────────────────────────────────────────────────

function useGreeting(): string {
  const [text, setText] = useState('Hello')
  useEffect(() => {
    const h = new Date().getHours()
    if (h < 12) setText('Good morning')
    else if (h < 17) setText('Good afternoon')
    else setText('Good evening')
  }, [])
  return text
}

// ── Snapshot card ─────────────────────────────────────────────────────────────

function SnapshotCard({
  label,
  title,
  sub,
  variant = 'purple',
}: {
  label: string
  title: string
  sub: string
  variant?: 'purple' | 'red' | 'amber' | 'green'
}) {
  const colors: Record<string, string> = {
    purple: 'border-[#6C63FF]/30 bg-[#6C63FF]/10',
    red: 'border-red-500/30 bg-red-500/10',
    amber: 'border-amber-500/30 bg-amber-500/10',
    green: 'border-emerald-500/30 bg-emerald-500/10',
  }
  const labelColors: Record<string, string> = {
    purple: 'text-[#9F99FF]',
    red: 'text-red-400',
    amber: 'text-amber-400',
    green: 'text-emerald-400',
  }
  return (
    <div className={`shrink-0 w-48 rounded-2xl border p-4 flex flex-col gap-2 ${colors[variant]}`}>
      <p className={`text-xs font-medium uppercase tracking-wide ${labelColors[variant]}`}>{label}</p>
      <p className="text-white font-semibold text-sm leading-snug line-clamp-2">{title}</p>
      <p className="text-[#8B8BA0] text-xs">{sub}</p>
    </div>
  )
}

// ── Course card with circular progress ───────────────────────────────────────

function CourseCard({ course }: { course: CourseProgress }) {
  const [expanded, setExpanded] = useState(false)
  const pct =
    course.progressPercent ??
    (course.totalTopics > 0 ? Math.round((course.completedTopics / course.totalTopics) * 100) : 0)
  const color = pct >= 70 ? '#10B981' : pct >= 30 ? '#F59E0B' : '#EF4444'
  const r = 26
  const circ = 2 * Math.PI * r
  const dash = circ * (1 - pct / 100)

  return (
    <div
      className="bg-[#1A1A2E] border border-white/8 rounded-2xl p-4 cursor-pointer hover:border-white/15 transition-colors"
      onClick={() => setExpanded((v) => !v)}
      role="button"
      aria-expanded={expanded}
    >
      <div className="flex items-center gap-3">
        <div className="shrink-0">
          <svg width="68" height="68" viewBox="0 0 68 68" aria-hidden="true">
            <circle cx="34" cy="34" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5" />
            <circle
              cx="34" cy="34" r={r} fill="none"
              stroke={color} strokeWidth="5"
              strokeDasharray={circ} strokeDashoffset={dash}
              strokeLinecap="round"
              transform="rotate(-90 34 34)"
            />
            <text x="34" y="38" textAnchor="middle" fill="white" fontSize="12" fontWeight="600">{pct}%</text>
          </svg>
        </div>
        <div className="min-w-0">
          <p className="text-white text-sm font-semibold truncate">{course.name}</p>
          <p className="text-[#8B8BA0] text-xs mt-0.5">{course.code}</p>
          <p className="text-[#8B8BA0] text-xs mt-1">
            {course.completedTopics}/{course.totalTopics} topics
          </p>
        </div>
      </div>
      {expanded && course.topics && course.topics.length > 0 && (
        <ul className="mt-3 border-t border-white/5 pt-3 flex flex-col gap-1.5">
          {course.topics.map((t) => (
            <li key={t.id} className="flex items-center gap-2 text-xs">
              <span className={t.completed ? 'text-emerald-400' : 'text-[#8B8BA0]'}>
                {t.completed ? '✓' : '○'}
              </span>
              <span className={t.completed ? 'text-[#8B8BA0] line-through' : 'text-white'}>{t.title}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ── Timeline item ─────────────────────────────────────────────────────────────

function TimelineItem({ event }: { event: UpcomingEvent }) {
  const urgent = event.daysUntil <= 3
  const dotColor =
    event.eventType === 'exam' ? '#EF4444' :
    event.eventType === 'ct' ? '#F97316' :
    event.eventType === 'assignment' ? '#3B82F6' : '#8B8BA0'

  return (
    <div className="flex items-start gap-3 py-3 border-b border-white/5 last:border-0">
      <div
        className="shrink-0 mt-1.5 w-2 h-2 rounded-full"
        style={{ backgroundColor: dotColor }}
        aria-hidden="true"
      />
      <div className="flex-1 min-w-0">
        <p className="text-white text-sm">{event.description}</p>
        <p className="text-[#8B8BA0] text-xs mt-0.5">
          {new Date(event.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          {' · '}
          {event.daysUntil === 0
            ? 'Today'
            : event.daysUntil === 1
            ? 'Tomorrow'
            : `in ${event.daysUntil} days`}
        </p>
      </div>
      {urgent && (
        <span className="shrink-0 text-[10px] font-bold text-red-400 border border-red-400/40 rounded px-1.5 py-0.5 uppercase">
          Urgent
        </span>
      )}
    </div>
  )
}

// ── Auto-generated study plan ─────────────────────────────────────────────────

function StudyPlan({ ctx }: { ctx: NonNullable<ReturnType<typeof useStudentData>['ctx']> }) {
  const [plan, setPlan] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [gen, setGen] = useState(0)

  const generate = useCallback(async () => {
    setLoading(true)
    setPlan(null)
    try {
      const res = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message:
            'Based on my data, give me a specific 3-point study plan for today. Be brief, use bullet points, be specific with course and topic names.',
          studentContext: ctx,
          conversationHistory: [],
        }),
      })
      if (!res.ok) throw new Error(`API ${res.status}`)
      const data = await res.json()
      setPlan(data.reply ?? data.content ?? data.message ?? null)
    } catch (e) {
      setPlan(`Could not generate study plan. ${e instanceof Error ? e.message : ''}`)
    } finally {
      setLoading(false)
    }
  }, [ctx])

  useEffect(() => {
    generate()
  }, [generate, gen])

  return (
    <section>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-white font-semibold text-base">Framer suggests for today</h2>
        <button
          onClick={() => setGen((n) => n + 1)}
          disabled={loading}
          className="flex items-center gap-1.5 text-xs text-[#8B8BA0] hover:text-white transition-colors disabled:opacity-40"
          aria-label="Regenerate study plan"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          Regenerate
        </button>
      </div>
      {loading ? (
        <div className="flex flex-col gap-2">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-12 bg-[#1A1A2E] rounded-xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="bg-[#1A1A2E] border border-[#6C63FF]/20 rounded-2xl p-5 text-sm text-[#D0D0E8] leading-relaxed">
          <ReactMarkdown>{plan ?? ''}</ReactMarkdown>
        </div>
      )}
    </section>
  )
}

// ── Dashboard skeleton ────────────────────────────────────────────────────────

function DashboardSkeleton() {
  return (
    <div className="p-5 md:p-8 flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <div className="h-8 w-56 bg-[#1A1A2E] rounded-lg animate-pulse" />
        <div className="h-4 w-80 bg-[#1A1A2E] rounded animate-pulse" />
      </div>
      <div className="flex gap-3 overflow-hidden">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="shrink-0 w-48 h-28 bg-[#1A1A2E] rounded-2xl animate-pulse" />
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-24 bg-[#1A1A2E] rounded-2xl animate-pulse" />
        ))}
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function FramerAgentHomePage() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const { ctx, loading, error, retry } = useStudentData()
  const greet = useGreeting()

  if (!mounted) return <div className="min-h-screen bg-[#0A0A0F]" />

  const firstName =
    ctx?.student?.fullName?.split(' ')[0] ??
    ctx?.student?.name?.split(' ')[0] ??
    'there'

  return (
    <AppShell>
      {loading && <DashboardSkeleton />}

      {error && !loading && (
        <div className="flex flex-col items-center justify-center h-full gap-4 p-8 text-center min-h-[60vh]">
          <AlertCircle className="text-red-400 w-8 h-8" />
          <p className="text-[#8B8BA0] text-sm max-w-sm">{error}</p>
          <button
            onClick={retry}
            className="text-sm text-white bg-[#6C63FF] hover:bg-[#5A52E0] px-5 py-2.5 rounded-lg transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {ctx && !loading && (
        <div className="p-5 md:p-8 flex flex-col gap-10 pb-28 md:pb-10">

          {/* A — Greeting header */}
          <header>
            <div className="flex items-center gap-2 mb-2">
              <Sparkles size={14} className="text-[#6C63FF]" />
              <span className="text-[#8B8BA0] text-xs tracking-wide uppercase">Framer Agent</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-white tracking-tight">
              {greet}, {firstName}
            </h1>
            <p className="text-[#8B8BA0] text-sm mt-1.5">
              {ctx.student.department}
              {ctx.student.semester != null && ` · Semester ${ctx.student.semester}`}
              {ctx.semester?.daysRemaining != null && ` · ${ctx.semester.daysRemaining} days left`}
            </p>
          </header>

          {/* B — Today's snapshot */}
          <section>
            <h2 className="text-white font-semibold text-base mb-4">Today&apos;s Snapshot</h2>
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {(() => {
                const events = ctx.upcomingEvents ?? []
                const nextExam = [...events]
                  .filter((e) => e.eventType === 'exam' || e.eventType === 'ct')
                  .sort((a, b) => a.daysUntil - b.daysUntil)[0]

                const weakest = [...(ctx.courses ?? [])]
                  .filter((c) => c.totalTopics > 0)
                  .sort((a, b) => (a.progressPercent ?? 0) - (b.progressPercent ?? 0))[0]

                const nextAssignment = [...events]
                  .filter((e) => e.eventType === 'assignment')
                  .sort((a, b) => a.daysUntil - b.daysUntil)[0]

                return (
                  <>
                    <SnapshotCard
                      label="Next Exam"
                      title={nextExam?.description ?? 'No exams scheduled'}
                      sub={
                        nextExam
                          ? nextExam.daysUntil === 0
                            ? 'Today'
                            : nextExam.daysUntil === 1
                            ? 'Tomorrow'
                            : `in ${nextExam.daysUntil} days`
                          : '—'
                      }
                      variant={nextExam && nextExam.daysUntil <= 5 ? 'red' : 'purple'}
                    />
                    <SnapshotCard
                      label="Weakest Course"
                      title={weakest?.name ?? 'No course data'}
                      sub={weakest ? `${weakest.progressPercent ?? 0}% complete` : '—'}
                      variant={(weakest?.progressPercent ?? 100) < 30 ? 'red' : 'amber'}
                    />
                    <SnapshotCard
                      label="Due Soon"
                      title={nextAssignment?.description ?? 'Nothing due'}
                      sub={
                        nextAssignment
                          ? nextAssignment.daysUntil <= 1
                            ? 'Tomorrow'
                            : `in ${nextAssignment.daysUntil} days`
                          : '—'
                      }
                      variant={nextAssignment && nextAssignment.daysUntil <= 2 ? 'amber' : 'green'}
                    />
                  </>
                )
              })()}
            </div>
          </section>

          {/* C — Course progress grid */}
          {ctx.courses && ctx.courses.length > 0 && (
            <section>
              <h2 className="text-white font-semibold text-base mb-4">Your Courses</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {ctx.courses.map((course) => (
                  <CourseCard key={course.id} course={course} />
                ))}
              </div>
            </section>
          )}

          {/* D — Upcoming timeline */}
          {ctx.upcomingEvents && ctx.upcomingEvents.length > 0 && (
            <section>
              <h2 className="text-white font-semibold text-base mb-4">What&apos;s coming up</h2>
              <div className="bg-[#1A1A2E] border border-white/8 rounded-2xl px-4">
                {[...ctx.upcomingEvents]
                  .sort((a, b) => a.daysUntil - b.daysUntil)
                  .slice(0, 8)
                  .map((event) => (
                    <TimelineItem key={event.id} event={event} />
                  ))}
              </div>
            </section>
          )}

          {/* E — Auto-generated study plan */}
          <StudyPlan ctx={ctx} />

        </div>
      )}
    </AppShell>
  )
}
