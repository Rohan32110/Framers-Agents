'use client'
export const dynamic = 'force-dynamic'

import { useEffect, useState } from 'react'
import { Sparkles, RefreshCw, AlertCircle, TrendingUp, BookOpen, Clock } from 'lucide-react'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import { DeadlineRadar } from '@/components/framer-agent/deadline-radar'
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
  const c = variant === 'red' ? '#F87171' : variant === 'amber' ? '#FBBF24' : variant === 'green' ? '#34D399' : '#7C5CFC'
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
  const c = variant === 'red' ? '#F87171' : variant === 'amber' ? '#FBBF24' : '#34D399'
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
  const c = variant === 'amber' ? '#FBBF24' : variant === 'green' ? '#34D399' : '#F87171'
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
  const palette = {
    sky:   { border: 'rgba(124,92,252,0.2)', glow: 'rgba(124,92,252,0.1)', label: '#A78BFA', sub: '#A78BFA' },
    red:   { border: 'rgba(248,113,113,0.25)', glow: 'rgba(248,113,113,0.1)', label: '#FCA5A5', sub: '#FCA5A5' },
    amber: { border: 'rgba(251,191,36,0.22)', glow: 'rgba(251,191,36,0.08)', label: '#FCD34D', sub: '#FCD34D' },
    green: { border: 'rgba(52,211,153,0.22)', glow: 'rgba(52,211,153,0.08)', label: '#6EE7B7', sub: '#6EE7B7' },
  }[variant]

  return (
    <div
      className="shrink-0 w-52 rounded-lg p-4 flex flex-col gap-2.5 relative overflow-hidden transition-all duration-300 hover:-translate-y-0.5"
      style={{
        background: 'var(--bg-card)',
        border: `1px solid ${palette.border}`,
        boxShadow: `0 4px 20px ${palette.glow}, 0 2px 8px rgba(0,0,0,0.08)`,
      }}
    >
      <div className="flex items-start justify-between">
        <p className="text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: palette.label }}>{label}</p>
        {svgType === 'exam' && <ExamSVG variant={variant} />}
        {svgType === 'weakness' && <WeaknessSVG variant={variant} />}
        {svgType === 'due' && <DueSVG variant={variant} />}
      </div>
      <p className="text-sm font-semibold leading-snug line-clamp-2" style={{ color: 'var(--text-primary)' }}>{title}</p>
      <p className="text-xs font-semibold" style={{ color: palette.sub }}>{sub}</p>
    </div>
  )
}

// ── Course accordion row ──────────────────────────────────────────────────────

function CourseRow({ course, expanded, onToggle }: { course: CourseProgress; expanded: boolean; onToggle: () => void }) {
  const pct = course.progressPercent ?? (course.totalTopics > 0 ? Math.round((course.completedTopics / course.totalTopics) * 100) : 0)
  const completed = course.completedTopics ?? 0
  const total = course.totalTopics ?? 0
  const remaining = total - completed
  const stripeColor = pct >= 70 ? '#34D399' : pct >= 30 ? '#FBBF24' : '#F87171'

  return (
    <div
      className="rounded-xl overflow-hidden transition-all duration-200"
      style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}
    >
      <div className="relative">
        {/* Left accent stripe */}
        <div className="absolute left-0 top-0 bottom-0 w-0.75" style={{ background: stripeColor }} />

        <button
          className="w-full flex items-center gap-4 px-5 pl-6 py-3.5 text-left transition-colors"
          onClick={onToggle}
          aria-expanded={expanded}
          style={{ background: expanded ? 'var(--bg-elevated)' : 'transparent' }}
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
            <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{course.name}</p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {course.code}
              {course.teacher ? ` · ${course.teacher}` : ''}
              {' · '}{completed}/{total} topics
              {remaining > 0 && <span style={{ color: stripeColor }}> · {remaining} left</span>}
            </p>
          </div>

          {/* Chevron */}
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"
            className="shrink-0 transition-transform duration-300"
            style={{ transform: expanded ? 'rotate(180deg)' : 'none', color: 'var(--text-muted)' }}>
            <path d="M2 4.5L7 9.5L12 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      {/* Topics list */}
      {expanded && course.topics && course.topics.length > 0 && (
        <div className="px-6 pb-4 pt-2" style={{ borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
          <ul className="flex flex-col gap-0.5">
            {course.topics.map((t) => (
              <li key={t.id} className="flex items-center gap-2.5 py-1 text-xs">
                {t.completed
                  ? <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="shrink-0"><circle cx="7" cy="7" r="6" fill="#34D39920" stroke="#34D399" strokeWidth="1.2"/><path d="M4 7L6 9L10 5" stroke="#34D399" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  : <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="shrink-0"><circle cx="7" cy="7" r="6" stroke="var(--border-mid)" strokeWidth="1.2"/></svg>
                }
                <span style={{
                  color: t.completed ? 'var(--text-muted)' : 'var(--text-secondary)',
                  textDecoration: t.completed ? 'line-through' : 'none',
                }}>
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
        <BookOpen size={14} style={{ color: '#7C5CFC' }} />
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
  const dotColor =
    event.eventType === 'exam'       ? '#F87171' :
    event.eventType === 'ct'         ? '#FB923C' :
    event.eventType === 'assignment' ? '#4F8EF7' : '#34D399'

  return (
    <div className="flex items-start gap-3 py-3" style={{ borderBottom: '1px solid var(--border-subtle)' }}>
      <div className="shrink-0 mt-1.5 relative">
        <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: dotColor }} />
        {urgent && (
          <div className="absolute inset-0 rounded-full" style={{ backgroundColor: dotColor, animation: 'radar-ping 1.5s ease-out infinite' }} />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm" style={{ color: 'var(--text-primary)' }}>{event.description}</p>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          {new Date(event.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
          {' · '}
          {event.daysUntil === 0 ? 'Today' : event.daysUntil === 1 ? 'Tomorrow' : `in ${event.daysUntil} days`}
        </p>
      </div>
      {urgent && (
        <span className="shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded-md uppercase tracking-wide"
          style={{ background: 'rgba(248,113,113,0.15)', color: '#FCA5A5', border: '1px solid rgba(248,113,113,0.3)' }}>
          Urgent
        </span>
      )}
    </div>
  )
}

// ── Section header ────────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-[10px] font-bold uppercase tracking-[0.15em] mb-3" style={{ color: 'var(--text-muted)' }}>
      {children}
    </h2>
  )
}

// ── Smart Study Plan ──────────────────────────────────────────────────────────

interface PlanSettings {
  studyHoursPerDay: number
  preferredStartTime: string
  examDateOverrides: ExamOverride[]
}

function SmartStudyPlan({ ctx, settings }: {
  ctx: NonNullable<ReturnType<typeof useStudentData>['ctx']>
  settings: PlanSettings | null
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
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M8 1L9.5 6.5H15L10.5 9.5L12 15L8 12L4 15L5.5 9.5L1 6.5H6.5L8 1Z"
              fill="#7C5CFC" opacity="0.9">
              <animate attributeName="opacity" values="0.9;1;0.9" dur="2s" repeatCount="indefinite" />
            </path>
          </svg>
          <SectionLabel>Framer suggests for today</SectionLabel>
        </div>
        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {settings?.preferredStartTime ?? '09:00'} · {settings?.studyHoursPerDay ?? 1.5}h/day
        </span>
      </div>
      {blocks.length > 0 ? (
        <StudyPlanBlock blocks={blocks} storageKey={`study-plan-${new Date().toDateString()}`} />
      ) : (
        <div className="rounded-lg p-5 text-sm leading-relaxed flex items-center gap-3"
          style={{ background: 'var(--bg-card)', border: '1px solid rgba(124,92,252,0.15)', color: 'var(--text-secondary)' }}>
          <RefreshCw size={15} style={{ color: '#7C5CFC' }} className="shrink-0" />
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
  const [settings, setSettings] = useState<PlanSettings | null>(null)

  useEffect(() => {
    if (!accessToken) return
    fetch('/api/study-settings', { headers: { Authorization: `Bearer ${accessToken}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setSettings({
          studyHoursPerDay: data.studyHoursPerDay ?? 1.5,
          preferredStartTime: data.preferredStartTime ?? '09:00',
          examDateOverrides: data.examDateOverrides ?? [],
        })
      })
      .catch(() => {})
  }, [accessToken])

  if (!mounted) return <div className="min-h-screen" style={{ background: 'var(--bg-base)' }} />

  const firstName = firstNameOf(ctx?.student, 'there')

  return (
    <AppShell>
      {loading && <DashboardSkeleton />}

      {error && !loading && (
        <div className="flex flex-col items-center justify-center h-full gap-4 p-8 text-center min-h-[60vh]">
          <AlertCircle className="w-8 h-8" style={{ color: '#F87171' }} />
          <p className="text-sm max-w-sm" style={{ color: 'var(--text-secondary)' }}>{error}</p>
          <button
            onClick={retry}
            className="text-sm font-semibold px-5 py-2.5 rounded-xl transition-all hover:opacity-90"
            style={{ background: 'linear-gradient(135deg,#7C5CFC,#4F8EF7)', color: '#fff' }}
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
                      <StatPill value={ctx.semester.daysRemaining} label="Days left" valueColor="#A78BFA" />
                    )}
                    <StatPill value={ctx.courses?.length ?? 0} label="Courses" valueColor="#67E8F9" />
                    <StatPill value={`${overall}%`} label="Progress" valueColor="#6EE7B7" />
                  </>
                }
              />
            )
          })()}

          {/* Today's Snapshot */}
          <section>
            <SectionLabel>Today&apos;s Snapshot</SectionLabel>
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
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
                      className="shrink-0 w-52 rounded-lg p-4 flex flex-col gap-2 relative overflow-hidden transition-all duration-300 hover:-translate-y-0.5"
                      style={{ background: 'var(--bg-card)', border: '1px solid rgba(52,211,153,0.2)', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
                    >
                      <div className="flex items-start justify-between">
                        <p className="text-[10px] font-bold uppercase tracking-[0.12em]" style={{ color: '#6EE7B7' }}>Overall Progress</p>
                        <TrendingUp size={20} style={{ color: '#34D399' }} />
                      </div>
                      {(() => {
                        const overall = ctx.courses && ctx.courses.length > 0
                          ? Math.round(ctx.courses.reduce((s, c) => s + (c.progressPercent ?? 0), 0) / ctx.courses.length)
                          : 0
                        return (
                          <>
                            <p className="text-2xl font-bold" style={{ color: '#34D399', fontFamily: 'var(--font-display)' }}>{overall}%</p>
                            <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: 'var(--border)' }}>
                              <div className="h-full rounded-full transition-all duration-700" style={{ width: `${overall}%`, background: 'linear-gradient(90deg,#34D399,#22D3EE)' }} />
                            </div>
                            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{ctx.courses?.length ?? 0} courses this semester</p>
                          </>
                        )
                      })()}
                    </div>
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
          <SmartStudyPlan ctx={mctx} settings={settings} />

          {/* Course list */}
          {ctx.courses && ctx.courses.length > 0 && (
            <CourseList courses={ctx.courses} />
          )}

          {/* Timeline */}
          {mergedEvents.length > 0 && (
            <section>
              <div className="flex items-center gap-2 mb-3">
                <Clock size={14} style={{ color: '#4F8EF7' }} />
                <SectionLabel>What&apos;s coming up</SectionLabel>
              </div>
              <div className="rounded-lg px-4" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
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
