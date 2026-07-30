'use client'
export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Sparkles, RefreshCw, AlertCircle, TrendingUp, BookOpen, Clock } from 'lucide-react'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import { DeadlineRadar } from '@/components/framer-agent/deadline-radar'
import { AgentActivity } from '@/components/framer-agent/agent-activity'
import { useStudySettings, type StudySettings } from '@/components/framer-agent/study-settings-provider'
import { StudyPlanBlock } from '@/components/framer-agent/study-plan-block'
import { PageHero, StatPill } from '@/components/framer-agent/page-hero'
import type { CourseProgress, UpcomingEvent } from '@/lib/framedit-api'
import type { StudyBlock } from '@/components/framer-agent/study-plan-block'
import { firstNameOf } from '@/lib/utils'
import { buildTodayPlan } from '@/lib/agent/scheduler'
import { mergeExamOverrides, type ExamOverride } from '@/lib/agent/merge-context'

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

// ── Animated SVG for snapshot cards ──────────────────────────────────────────

function ExamSVG({ variant }: { variant: 'sky' | 'red' | 'amber' | 'green' }) {
  const c = variant === 'red' ? 'var(--accent-sky)' : variant === 'amber' ? 'var(--accent-sky)' : variant === 'green' ? 'var(--accent-sky)' : 'var(--accent-sky)'
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect x="6" y="4" width="20" height="24" rx="3" stroke={c} strokeWidth="1.5" fill={`${c}15`} />
      <line x1="10" y1="11" x2="22" y2="11" stroke={c} strokeWidth="1.3" strokeLinecap="round">
        <animate attributeName="x2" values="10;22;22" dur="1s" fill="freeze" />
      </line>
      <line x1="10" y1="15" x2="18" y2="15" stroke={c} strokeWidth="1.3" strokeLinecap="round" opacity="0.7">
        <animate attributeName="x2" values="10;18;18" dur="1.2s" fill="freeze" />
      </line>
      <line x1="10" y1="19" x2="20" y2="19" stroke={c} strokeWidth="1.3" strokeLinecap="round" opacity="0.4">
        <animate attributeName="x2" values="10;20;20" dur="1.4s" fill="freeze" />
      </line>
      <circle cx="24" cy="6" r="3" fill={c} opacity="0.8">
        <animate attributeName="r" values="3;3.8;3" dur="2s" repeatCount="indefinite" />
      </circle>
    </svg>
  )
}

function WeaknessSVG({ variant }: { variant: 'sky' | 'red' | 'amber' | 'green' }) {
  const c = variant === 'red' ? 'var(--accent-sky)' : variant === 'amber' ? 'var(--accent-sky)' : 'var(--accent-sky)'
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="11" stroke={c} strokeWidth="1.5" fill={`${c}10`} />
      <path d="M16 9v7l4 3" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16" cy="16" r="2" fill={c}>
        <animate attributeName="opacity" values="1;0.4;1" dur="1.5s" repeatCount="indefinite" />
      </circle>
      <circle cx="16" cy="4" r="1.5" fill={c} opacity="0.4">
        <animate attributeName="opacity" values="0.4;1;0.4" dur="2s" repeatCount="indefinite" />
      </circle>
    </svg>
  )
}

function DueSVG({ variant }: { variant: 'sky' | 'red' | 'amber' | 'green' }) {
  const c = variant === 'amber' ? 'var(--accent-sky)' : variant === 'green' ? 'var(--accent-sky)' : 'var(--accent-sky)'
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect x="5" y="7" width="22" height="20" rx="3" stroke={c} strokeWidth="1.5" fill={`${c}12`} />
      <line x1="5" y1="12" x2="27" y2="12" stroke={c} strokeWidth="1.3" opacity="0.6" />
      <line x1="10" y1="4" x2="10" y2="9" stroke={c} strokeWidth="1.8" strokeLinecap="round" />
      <line x1="22" y1="4" x2="22" y2="9" stroke={c} strokeWidth="1.8" strokeLinecap="round" />
      <rect x="10" y="16" width="5" height="5" rx="1" fill={c} opacity="0.5">
        <animate attributeName="opacity" values="0.5;1;0.5" dur="2s" repeatCount="indefinite" />
      </rect>
    </svg>
  )
}

// ── Snapshot card ─────────────────────────────────────────────────────────────

function SnapshotCard({
  label, title, sub, variant = 'sky',
  svgType,
}: {
  label: string; title: string; sub: string; variant?: 'sky' | 'red' | 'amber' | 'green'
  svgType: 'exam' | 'weakness' | 'due'
}) {
  // One card treatment for every variant — colour never encodes state here.

  return (
    <div
      className="min-w-0 rounded-lg p-4 flex flex-col gap-2.5 relative overflow-hidden transition-all duration-300 hover:-translate-y-0.5"
      style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
    >
      <div className="flex items-start justify-between">
        <p className="text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: 'var(--muted-foreground)' }}>{label}</p>
        {svgType === 'exam' && <ExamSVG variant={variant} />}
        {svgType === 'weakness' && <WeaknessSVG variant={variant} />}
        {svgType === 'due' && <DueSVG variant={variant} />}
      </div>
      <p className="text-sm font-semibold leading-snug line-clamp-2" style={{ color: 'var(--foreground)' }}>{title}</p>
      <p className="text-xs font-semibold" style={{ color: 'var(--accent-sky)' }}>{sub}</p>
    </div>
  )
}

// ── Course accordion row ──────────────────────────────────────────────────────

function CourseRow({ course, expanded, onToggle }: { course: CourseProgress; expanded: boolean; onToggle: () => void }) {
  const pct = course.progressPercent ?? (course.totalTopics > 0 ? Math.round((course.completedTopics / course.totalTopics) * 100) : 0)
  const completed = course.completedTopics ?? 0
  const total = course.totalTopics ?? 0
  const remaining = total - completed
  const stripeColor = pct >= 70 ? 'var(--accent-sky)' : pct >= 30 ? 'var(--accent-sky)' : 'var(--accent-sky)'

  return (
    <div
      className="rounded-xl overflow-hidden transition-all duration-200"
      style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
    >
      <div className="relative">
        {/* Left accent stripe */}
        <div className="absolute left-0 top-0 bottom-0 w-0.75" style={{ background: stripeColor }} />

        <button
          className="w-full flex items-center gap-4 px-5 pl-6 py-3.5 text-left transition-colors"
          onClick={onToggle}
          aria-expanded={expanded}
          style={{ background: expanded ? 'var(--muted)' : 'transparent' }}
        >
          {/* Percent + mini bar */}
          <div className="shrink-0 w-10 flex flex-col items-center gap-1">
            <span className="text-sm font-bold leading-none" style={{ color: stripeColor, fontFamily: 'var(--font-display)' }}>{pct}%</span>
            <div className="w-10 h-1 rounded-full overflow-hidden" style={{ background: 'var(--border)' }}>
              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: stripeColor }} />
            </div>
          </div>

          {/* Name + meta */}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold truncate" style={{ color: 'var(--foreground)' }}>{course.name}</p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
              {course.code}
              {course.teacher ? ` · ${course.teacher}` : ''}
              {' · '}{completed}/{total} topics
              {remaining > 0 && <span style={{ color: stripeColor }}> · {remaining} left</span>}
            </p>
          </div>

          {/* Chevron */}
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"
            className="shrink-0 transition-transform duration-300"
            style={{ transform: expanded ? 'rotate(180deg)' : 'none', color: 'var(--muted-foreground)' }}>
            <path d="M2 4.5L7 9.5L12 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      {/* Topics list */}
      {expanded && course.topics && course.topics.length > 0 && (
        <div className="px-6 pb-4 pt-3" style={{ borderTop: '1px solid var(--border)', background: 'var(--muted)' }}>
          {/* Multi-column so a 76-topic course stays scannable instead of
              running the page on for screens at a time. */}
          <ul className="grid grid-cols-1 gap-x-8 gap-y-0.5 sm:grid-cols-2 xl:grid-cols-3">
            {course.topics.map((t) => (
              <li key={t.id} className="flex items-start gap-2.5 py-1 text-xs">
                {t.completed
                  ? <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="mt-0.5 shrink-0"><circle cx="7" cy="7" r="6" fill="transparent" stroke="var(--accent-sky)" strokeWidth="1.2"/><path d="M4 7L6 9L10 5" stroke="var(--accent-sky)" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  : <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="mt-0.5 shrink-0"><circle cx="7" cy="7" r="6" stroke="var(--border)" strokeWidth="1.2"/></svg>
                }
                <span
                  className="min-w-0"
                  style={{
                    color: 'var(--muted-foreground)',
                    textDecoration: t.completed ? 'line-through' : 'none',
                  }}
                >
                  {t.title}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

// ── Course accordion list ─────────────────────────────────────────────────────

function CourseList({ courses }: { courses: CourseProgress[] }) {
  const [expandedId, setExpandedId] = useState<string | null>(null)
  return (
    <section>
      <div className="flex items-center gap-2 mb-3">
        <BookOpen size={14} style={{ color: 'var(--accent-sky)' }} />
        <SectionLabel>Your Courses</SectionLabel>
      </div>
      <div className="flex flex-col gap-2">
        {courses.map((course) => (
          <CourseRow
            key={course.id}
            course={course}
            expanded={expandedId === course.id}
            onToggle={() => setExpandedId(expandedId === course.id ? null : course.id)}
          />
        ))}
      </div>
    </section>
  )
}

// ── Timeline item ─────────────────────────────────────────────────────────────

function TimelineItem({ event }: { event: UpcomingEvent }) {
  const urgent = event.daysUntil <= 3
  const dotColor = 'var(--accent-sky)'

  return (
    <div className="flex items-start gap-3 py-3" style={{ borderBottom: '1px solid var(--border)' }}>
      <div className="shrink-0 mt-1.5 relative">
        <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: dotColor }} />
        {urgent && (
          <div className="absolute inset-0 rounded-full" style={{ backgroundColor: dotColor, animation: 'radar-ping 1.5s ease-out infinite' }} />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm" style={{ color: 'var(--foreground)' }}>{event.description}</p>
        <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>
          {new Date(event.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          {' · '}
          {event.daysUntil === 0 ? 'Today' : event.daysUntil === 1 ? 'Tomorrow' : `in ${event.daysUntil} days`}
        </p>
      </div>
      {urgent && (
        <span className="shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded-md uppercase tracking-wide"
          style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', border: '1px solid var(--danger-border)' }}>
          Urgent
        </span>
      )}
    </div>
  )
}

// ── Section header ────────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-[10px] font-bold uppercase tracking-[0.15em] mb-3" style={{ color: 'var(--muted-foreground)' }}>
      {children}
    </h2>
  )
}

// ── Smart Study Plan ──────────────────────────────────────────────────────────

/** The subset of study settings the plan actually needs. */
type PlanSettings = Pick<
  StudySettings,
  'studyHoursPerDay' | 'preferredStartTime' | 'examDateOverrides'
>

function SmartStudyPlan({ ctx, settings, accessToken }: {
  ctx: NonNullable<ReturnType<typeof useStudentData>['ctx']>
  settings: PlanSettings | null
  /** Required for "Add to Calendar" — without it the button silently no-ops. */
  accessToken?: string | null
}) {
  const today = buildTodayPlan({
    courses: ctx.courses ?? [],
    events: ctx.upcomingEvents ?? [],
    overrides: settings?.examDateOverrides ?? [],
    studyHoursPerDay: settings?.studyHoursPerDay ?? 1.5,
    preferredStartTime: settings?.preferredStartTime ?? '09:00',
  })

  const blocks: StudyBlock[] = today.blocks.map((b) => ({
    time: `${b.startLabel} - ${b.endLabel}`,
    course: b.courseName,
    topic: b.subtopics[0] ?? 'Continue from where you left off',
    reason: b.reason,
  }))

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-3">
        {/* `SectionLabel` carries its own mb-3, which knocked the text out of
            line with the icon — reset it here so the row is truly centred. */}
        <div className="flex items-center gap-2">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0">
            <path d="M8 1L9.5 6.5H15L10.5 9.5L12 15L8 12L4 15L5.5 9.5L1 6.5H6.5L8 1Z"
              fill="var(--accent-sky)" opacity="0.9">
              <animate attributeName="opacity" values="0.9;1;0.9" dur="2s" repeatCount="indefinite" />
            </path>
          </svg>
          <h2 className="text-[10px] font-bold uppercase tracking-[0.15em] leading-none" style={{ color: 'var(--muted-foreground)' }}>
            Framer suggests for today
          </h2>
        </div>
        <span className="shrink-0 text-[11px] leading-none" style={{ color: 'var(--muted-foreground)' }}>
          {settings?.preferredStartTime ?? '09:00'} · {settings?.studyHoursPerDay ?? 1.5}h/day
        </span>
      </div>
      {blocks.length > 0 ? (
        <StudyPlanBlock
          blocks={blocks}
          storageKey={`study-plan-${new Date().toDateString()}`}
          accessToken={accessToken}
        />
      ) : (
        <div className="rounded-lg p-5 text-sm leading-relaxed flex items-center gap-3"
          style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
          <RefreshCw size={15} style={{ color: 'var(--accent-sky)' }} className="shrink-0" />
          No study blocks fit today — either everything is complete, or the day is nearly over. Adjust hours in Preferences.
        </div>
      )}
    </section>
  )
}

// ── Dashboard skeleton ────────────────────────────────────────────────────────

function DashboardSkeleton() {
  return (
    <div className="p-5 md:p-8 flex flex-col gap-8">
      <div className="h-28 rounded-lg skeleton" />
      <div className="flex gap-3 overflow-hidden">
        {[...Array(3)].map((_, i) => (
          <div key={i} className="shrink-0 w-52 h-32 rounded-lg skeleton" />
        ))}
      </div>
      <div className="flex flex-col gap-2">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-14 rounded-xl skeleton" />
        ))}
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function FramerAgentHomePage() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const { ctx, loading, error, retry, accessToken } = useStudentData()
  const greet = useGreeting()
  // Shared with the Settings page — saving there updates the plan below
  // immediately, with no refetch or reload.
  const { settings } = useStudySettings()

  if (!mounted) return <div className="min-h-screen" style={{ background: 'var(--background)' }} />

  const firstName = firstNameOf(ctx?.student, 'there')

  return (
    <AppShell>
      {loading && <DashboardSkeleton />}

      {error && !loading && (
        <div className="flex flex-col items-center justify-center h-full gap-4 p-8 text-center min-h-[60vh]">
          <AlertCircle className="w-8 h-8" style={{ color: 'var(--accent-sky)' }} />
          <p className="text-sm max-w-sm" style={{ color: 'var(--muted-foreground)' }}>{error}</p>
          <button
            onClick={retry}
            className="text-sm font-semibold px-5 py-2.5 rounded-xl transition-all hover:opacity-90"
            style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
          >
            Retry
          </button>
        </div>
      )}

      {ctx && !loading && (() => {
        // Merge the student's manual exam-date overrides into the live event
        // list ONCE, so every surface below (snapshot cards, radar, timeline,
        // study plan) sees the same authoritative dates — not just the plan.
        const mergedEvents = mergeExamOverrides(
          ctx.upcomingEvents ?? [],
          settings?.examDateOverrides ?? [],
          ctx.courses ?? []
        )
        const mctx = { ...ctx, upcomingEvents: mergedEvents }
        return (
        <div className="p-5 md:p-8 flex flex-col gap-6 pb-28 md:pb-10">

          {/* Hero */}
          {(() => {
            const overall = ctx.courses && ctx.courses.length > 0
              ? Math.round(ctx.courses.reduce((s, c) => s + (c.progressPercent ?? 0), 0) / ctx.courses.length)
              : 0
            return (
              <PageHero
                Icon={Sparkles}
                eyebrow="Command Center"
                title={`${greet}, ${firstName}`}
                description="Your daily study intelligence — deadlines, plan, and course progress at a glance."
                accentColor="violet"
                stats={
                  <>
                    {ctx.semester?.daysRemaining != null && (
                      <StatPill value={ctx.semester.daysRemaining} label="Days left" />
                    )}
                    <StatPill value={ctx.courses?.length ?? 0} label="Courses" />
                    <StatPill value={`${overall}%`} label="Progress" />
                  </>
                }
              />
            )
          })()}

          {/* Risk alerts live on the Alerts page, not here — Home stays a summary. */}

          {/* Today's Snapshot */}
          <section>
            <SectionLabel>Today&apos;s Snapshot</SectionLabel>
            <div className="grid grid-cols-2 gap-3 pb-1 lg:grid-cols-[repeat(4,minmax(0,1fr))_1.5fr]">
              {(() => {
                // Only future events — a past exam/assignment must never show as "in -1 days".
                const events = mergedEvents.filter((e) => e.daysUntil >= 0)
                const nextExam = [...events].filter((e) => e.eventType === 'exam' || e.eventType === 'ct').sort((a, b) => a.daysUntil - b.daysUntil)[0]
                const weakest = [...(ctx.courses ?? [])].filter((c) => c.totalTopics > 0).sort((a, b) => (a.progressPercent ?? 0) - (b.progressPercent ?? 0))[0]
                const nextAssignment = [...events].filter((e) => e.eventType === 'assignment').sort((a, b) => a.daysUntil - b.daysUntil)[0]
                return (
                  <>
                    <SnapshotCard
                      svgType="exam"
                      label="Next Exam"
                      title={nextExam?.description ?? 'No exams scheduled'}
                      sub={nextExam ? (nextExam.daysUntil === 0 ? 'Today' : nextExam.daysUntil === 1 ? 'Tomorrow' : `in ${nextExam.daysUntil} days`) : '—'}
                      variant={nextExam && nextExam.daysUntil <= 5 ? 'red' : 'sky'}
                    />
                    <SnapshotCard
                      svgType="weakness"
                      label="Focus Course"
                      title={weakest?.name ?? 'No course data'}
                      sub={weakest ? `${weakest.progressPercent ?? 0}% complete` : '—'}
                      variant={(weakest?.progressPercent ?? 100) < 30 ? 'red' : 'amber'}
                    />
                    <SnapshotCard
                      svgType="due"
                      label="Due Soon"
                      title={nextAssignment?.description ?? 'Nothing due'}
                      sub={nextAssignment ? (nextAssignment.daysUntil <= 1 ? 'Tomorrow' : `in ${nextAssignment.daysUntil} days`) : '—'}
                      variant={nextAssignment && nextAssignment.daysUntil <= 2 ? 'amber' : 'green'}
                    />
                    {/* Overall progress card */}
                    <div
                      className="min-w-0 rounded-lg p-4 flex flex-col gap-2 relative overflow-hidden transition-all duration-300 hover:-translate-y-0.5"
                      style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
                    >
                      <div className="flex items-start justify-between">
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: 'var(--accent-sky)' }}>Overall Progress</p>
                        <TrendingUp size={20} style={{ color: 'var(--accent-sky)' }} />
                      </div>
                      {(() => {
                        const overall = ctx.courses && ctx.courses.length > 0
                          ? Math.round(ctx.courses.reduce((s, c) => s + (c.progressPercent ?? 0), 0) / ctx.courses.length)
                          : 0
                        return (
                          <>
                            <p className="text-2xl font-bold" style={{ color: 'var(--accent-sky)', fontFamily: 'var(--font-display)' }}>{overall}%</p>
                            <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: 'var(--border)' }}>
                              <div className="h-full rounded-full transition-all duration-700" style={{ width: `${overall}%`, background: 'var(--accent-sky)' }} />
                            </div>
                            <p className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>{ctx.courses?.length ?? 0} courses this semester</p>
                          </>
                        )
                      })()}
                    </div>

                    {/* Live agent feed — fills the dead space at the end of the
                        row. Wider than a stat card because it holds text, and
                        height-capped so its history scrolls in place. */}
                    <AgentActivity
                      context="home"
                      className="col-span-2 h-44 min-w-0 lg:col-span-1"
                    />
                  </>
                )
              })()}
            </div>
          </section>

          {/* Deadline Radar */}
          {mergedEvents.length > 0 && (
            <DeadlineRadar events={mergedEvents} courses={ctx.courses ?? []} />
          )}

          {/* Smart Study Plan */}
          <SmartStudyPlan ctx={mctx} settings={settings} accessToken={accessToken} />

          {/* Course list */}
          {ctx.courses && ctx.courses.length > 0 && (
            <CourseList courses={ctx.courses} />
          )}

          {/* Timeline */}
          {mergedEvents.length > 0 && (
            <section>
              <div className="flex items-center gap-2 mb-3">
                <Clock size={14} style={{ color: 'var(--accent-sky)' }} />
                <SectionLabel>What&apos;s coming up</SectionLabel>
              </div>
              <div className="rounded-lg px-4" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
                {[...mergedEvents]
                  .filter((e) => e.daysUntil >= 0)
                  .sort((a, b) => a.daysUntil - b.daysUntil)
                  .slice(0, 8)
                  .map((event) => (
                    <TimelineItem key={event.id} event={event} />
                  ))}
              </div>
            </section>
          )}

        </div>
        )
      })()}
    </AppShell>
  )
}
