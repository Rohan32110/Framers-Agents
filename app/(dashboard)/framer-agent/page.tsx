'use client'

import { useEffect, useState, useCallback } from 'react'
import { Sparkles, RefreshCw, AlertCircle, Zap } from 'lucide-react'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import { DeadlineRadar } from '@/components/framer-agent/deadline-radar'
import { RiskAlert } from '@/components/framer-agent/risk-alert'
import { StudyPlanBlock } from '@/components/framer-agent/study-plan-block'
import type { CourseProgress, UpcomingEvent } from '@/lib/framedit-api'
import type { StudyBlock } from '@/components/framer-agent/study-plan-block'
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
  label, title, sub, variant = 'purple',
}: {
  label: string; title: string; sub: string; variant?: 'purple' | 'red' | 'amber' | 'green'
}) {
  const colors: Record<string, string> = {
    purple: 'border-primary/20 bg-white',
    red: 'border-red-200 bg-white',
    amber: 'border-amber-200 bg-white',
    green: 'border-emerald-200 bg-white',
  }
  const labelColors: Record<string, string> = {
    purple: 'text-primary', red: 'text-red-600', amber: 'text-amber-600', green: 'text-emerald-600',
  }
  const dotColors: Record<string, string> = {
    purple: 'bg-primary', red: 'bg-red-500', amber: 'bg-amber-500', green: 'bg-emerald-500',
  }
  return (
    <div className={`shrink-0 w-48 rounded-2xl border p-4 flex flex-col gap-2 card-shadow ${colors[variant]}`}>
      <div className="flex items-center gap-1.5">
        <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColors[variant]}`} />
        <p className={`text-xs font-semibold uppercase tracking-wide ${labelColors[variant]}`}>{label}</p>
      </div>
      <p className="text-foreground font-semibold text-sm leading-snug line-clamp-2">{title}</p>
      <p className="text-muted-foreground text-xs">{sub}</p>
    </div>
  )
}

// ── Course card ───────────────────────────────────────────────────────────────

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
      className="bg-white border border-border rounded-2xl p-4 cursor-pointer hover:border-primary/30 transition-colors card-shadow"
      onClick={() => setExpanded((v) => !v)}
      role="button"
      aria-expanded={expanded}
    >
      <div className="flex items-center gap-3">
        <div className="shrink-0">
          <svg width="68" height="68" viewBox="0 0 68 68" aria-hidden="true">
            <circle cx="34" cy="34" r={r} fill="none" stroke="#E5E7EB" strokeWidth="5" />
            <circle
              cx="34" cy="34" r={r} fill="none"
              stroke={color} strokeWidth="5"
              strokeDasharray={circ} strokeDashoffset={dash}
              strokeLinecap="round"
              transform="rotate(-90 34 34)"
            />
            <text x="34" y="38" textAnchor="middle" fill="#111827" fontSize="12" fontWeight="600">{pct}%</text>
          </svg>
        </div>
        <div className="min-w-0">
          <p className="text-foreground text-sm font-semibold truncate">{course.name}</p>
          <p className="text-muted-foreground text-xs mt-0.5">{course.code}</p>
          <p className="text-muted-foreground text-xs mt-1">{course.completedTopics}/{course.totalTopics} topics</p>
        </div>
      </div>
      {expanded && course.topics && course.topics.length > 0 && (
        <ul className="mt-3 border-t border-border pt-3 flex flex-col gap-1.5">
          {course.topics.map((t) => (
            <li key={t.id} className="flex items-center gap-2 text-xs">
              <span className={t.completed ? 'text-emerald-600' : 'text-muted-foreground'}>
                {t.completed ? '✓' : '○'}
              </span>
              <span className={t.completed ? 'text-muted-foreground line-through' : 'text-foreground'}>{t.title}</span>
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
    event.eventType === 'assignment' ? '#3B82F6' : '#10B981'

  return (
    <div className="flex items-start gap-3 py-3 border-b border-border last:border-0">
      <div className="shrink-0 mt-1.5 w-2 h-2 rounded-full" style={{ backgroundColor: dotColor }} aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="text-foreground text-sm">{event.description}</p>
        <p className="text-muted-foreground text-xs mt-0.5">
          {new Date(event.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          {' · '}
          {event.daysUntil === 0 ? 'Today' : event.daysUntil === 1 ? 'Tomorrow' : `in ${event.daysUntil} days`}
        </p>
      </div>
      {urgent && (
        <span className="shrink-0 text-[10px] font-bold text-red-600 bg-red-50 border border-red-200 rounded px-1.5 py-0.5 uppercase">
          Urgent
        </span>
      )}
    </div>
  )
}

// ── Crunch Week Detector ──────────────────────────────────────────────────────

function CrunchWeekBanner({ events }: { events: UpcomingEvent[] }) {
  const [dismissed, setDismissed] = useState(false)

  // Find weeks where 2+ non-holiday events fall within any 3-day window in the next 14 days
  const upcoming = events.filter((e) => e.eventType !== 'holiday' && e.daysUntil <= 14)
  let crunch: UpcomingEvent[] = []

  for (let i = 0; i < upcoming.length; i++) {
    const window = upcoming.filter(
      (e) => Math.abs(e.daysUntil - upcoming[i].daysUntil) <= 3
    )
    if (window.length >= 2 && window.length > crunch.length) crunch = window
  }

  if (crunch.length < 2 || dismissed) return null

  return (
    <div className="flex items-start gap-3 px-4 py-3 rounded-xl border border-amber-200 bg-amber-50">
      <Zap size={15} className="text-amber-600 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="text-amber-900 text-sm font-medium">Heavy week ahead</p>
        <p className="text-amber-700 text-xs mt-0.5">
          {crunch.map((e) => e.description).join(' + ')} — all within a few days of each other. Start preparing now.
        </p>
      </div>
      <button
        onClick={() => setDismissed(true)}
        className="text-amber-500 hover:text-amber-700 transition-colors text-xs shrink-0"
        aria-label="Dismiss"
      >
        ✕
      </button>
    </div>
  )
}

// ── Smart Study Plan ─────────────────────────────────────────────────────────

function SmartStudyPlan({ ctx }: { ctx: NonNullable<ReturnType<typeof useStudentData>['ctx']> }) {
  const [mode, setMode] = useState<'loading' | 'text' | 'blocks'>('loading')
  const [textPlan, setTextPlan] = useState<string | null>(null)
  const [blocks, setBlocks] = useState<StudyBlock[]>([])
  const [gen, setGen] = useState(0)

  const generate = useCallback(async () => {
    setMode('loading')
    setTextPlan(null)
    setBlocks([])
    try {
      const res = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: 'Give me a specific study plan for today as structured JSON time blocks. Name exact topics and courses.',
          studentContext: ctx,
          conversationHistory: [],
          requestStructured: true,
        }),
      })
      if (!res.ok) throw new Error(`API ${res.status}`)
      const data = await res.json()
      const reply: string = data.response ?? data.reply ?? ''

      // Try to extract structured JSON block
      const match = reply.match(/```json\s*([\s\S]*?)```/) || reply.match(/\{[\s\S]*"type"\s*:\s*"study_plan"[\s\S]*\}/)
      if (match) {
        try {
          const parsed = JSON.parse(match[1] ?? match[0])
          if (parsed.type === 'study_plan' && Array.isArray(parsed.blocks)) {
            setBlocks(parsed.blocks)
            setMode('blocks')
            return
          }
        } catch { /* fall through to text */ }
      }

      setTextPlan(reply)
      setMode('text')
    } catch (e) {
      setTextPlan(`Could not generate study plan. ${e instanceof Error ? e.message : ''}`)
      setMode('text')
    }
  }, [ctx])

  useEffect(() => { generate() }, [generate, gen])

  return (
    <section>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-white font-semibold text-base">Framer suggests for today</h2>
        <button
          onClick={() => setGen((n) => n + 1)}
          disabled={mode === 'loading'}
          className="flex items-center gap-1.5 text-xs text-[#8B8BA0] hover:text-white transition-colors disabled:opacity-40"
          aria-label="Regenerate study plan"
        >
          <RefreshCw size={13} className={mode === 'loading' ? 'animate-spin' : ''} />
          Regenerate
        </button>
      </div>
      {mode === 'loading' && (
        <div className="flex flex-col gap-2">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-12 bg-muted rounded-xl animate-pulse" />
          ))}
        </div>
      )}
      {mode === 'blocks' && blocks.length > 0 && (
        <StudyPlanBlock blocks={blocks} storageKey={`study-plan-${new Date().toDateString()}`} />
      )}
      {mode === 'text' && (
        <div className="bg-white border border-primary/15 rounded-2xl p-5 text-sm text-foreground leading-relaxed card-shadow">
          <ReactMarkdown>{textPlan ?? ''}</ReactMarkdown>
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
        <div className="h-8 w-56 bg-muted rounded-lg animate-pulse" />
        <div className="h-4 w-80 bg-muted rounded animate-pulse" />
      </div>
      <div className="flex gap-3 overflow-hidden">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="shrink-0 w-48 h-28 bg-muted rounded-2xl animate-pulse" />
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-24 bg-muted rounded-2xl animate-pulse" />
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

  if (!mounted) return <div className="min-h-screen bg-background" />

  const firstName =
    ctx?.student?.fullName?.split(' ')[0] ??
    ctx?.student?.name?.split(' ')[0] ??
    'there'

  return (
    <AppShell>
      {loading && <DashboardSkeleton />}

      {error && !loading && (
        <div className="flex flex-col items-center justify-center h-full gap-4 p-8 text-center min-h-[60vh]">
          <AlertCircle className="text-destructive w-8 h-8" />
          <p className="text-muted-foreground text-sm max-w-sm">{error}</p>
          <button
            onClick={retry}
            className="text-sm text-primary-foreground bg-primary hover:bg-primary/90 px-5 py-2.5 rounded-lg transition-colors"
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
              <Sparkles size={14} className="text-primary" />
              <span className="text-muted-foreground text-xs tracking-wide uppercase font-medium">Framer Agent</span>
            </div>
            <h1 className="text-2xl md:text-3xl font-bold text-foreground tracking-tight text-balance">
              {greet}, {firstName}
            </h1>
            <p className="text-muted-foreground text-sm mt-1.5">
              {ctx.student.department}
              {ctx.student.semester != null && ` · Semester ${ctx.student.semester}`}
              {ctx.semester?.daysRemaining != null && ` · ${ctx.semester.daysRemaining} days left`}
            </p>
          </header>

          {/* B — Proactive risk alerts */}
          <RiskAlert ctx={ctx} />

          {/* C — Crunch week detector */}
          {ctx.upcomingEvents && ctx.upcomingEvents.length > 0 && (
            <CrunchWeekBanner events={ctx.upcomingEvents} />
          )}

          {/* D — Today's snapshot */}
          <section>
            <h2 className="text-foreground font-semibold text-base mb-4">Today&apos;s Snapshot</h2>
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
                      sub={nextExam ? (nextExam.daysUntil === 0 ? 'Today' : nextExam.daysUntil === 1 ? 'Tomorrow' : `in ${nextExam.daysUntil} days`) : '—'}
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
                      sub={nextAssignment ? (nextAssignment.daysUntil <= 1 ? 'Tomorrow' : `in ${nextAssignment.daysUntil} days`) : '—'}
                      variant={nextAssignment && nextAssignment.daysUntil <= 2 ? 'amber' : 'green'}
                    />
                  </>
                )
              })()}
            </div>
          </section>

          {/* E — Deadline Radar */}
          {ctx.upcomingEvents && ctx.upcomingEvents.length > 0 && (
            <DeadlineRadar events={ctx.upcomingEvents} courses={ctx.courses ?? []} />
          )}

          {/* F — Smart study plan */}
          <SmartStudyPlan ctx={ctx} />

          {/* G — Course progress grid */}
          {ctx.courses && ctx.courses.length > 0 && (
            <section>
              <h2 className="text-foreground font-semibold text-base mb-4">Your Courses</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {ctx.courses.map((course) => (
                  <CourseCard key={course.id} course={course} />
                ))}
              </div>
            </section>
          )}

          {/* H — Upcoming timeline */}
          {ctx.upcomingEvents && ctx.upcomingEvents.length > 0 && (
            <section>
              <h2 className="text-foreground font-semibold text-base mb-4">What&apos;s coming up</h2>
              <div className="bg-white border border-border rounded-2xl px-4 card-shadow">
                {[...ctx.upcomingEvents]
                  .sort((a, b) => a.daysUntil - b.daysUntil)
                  .slice(0, 8)
                  .map((event) => (
                    <TimelineItem key={event.id} event={event} />
                  ))}
              </div>
            </section>
          )}

        </div>
      )}
    </AppShell>
  )
}
