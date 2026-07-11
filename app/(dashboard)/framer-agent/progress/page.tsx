'use client'
export const dynamic = 'force-dynamic'

import { useState } from 'react'
import { ChevronDown, AlertCircle, ArrowUp, Minus, BarChart2, ArrowRight } from 'lucide-react'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import { PageHero, StatPill } from '@/components/framer-agent/page-hero'
import { useRouter } from 'next/navigation'
import type { CourseProgress } from '@/lib/framedit-api'

// ── Animated progress bar ─────────────────────────────────────────────────────

function ProgressBar({ pct, height = 6 }: { pct: number; height?: number }) {
  const color =
    pct >= 100 ? '#7C5CFC' :
    pct >= 70  ? '#34D399' :
    pct >= 30  ? '#FBBF24' : '#F87171'
  const colorEnd =
    pct >= 100 ? '#4F8EF7' :
    pct >= 70  ? '#22D3EE' :
    pct >= 30  ? '#FB923C' : '#FB923C'

  return (
    <div className="w-full rounded-full overflow-hidden" style={{ height, background: 'var(--border)' }}>
      <div
        className="h-full rounded-full"
        style={{
          width: `${pct}%`,
          background: `linear-gradient(90deg, ${color}, ${colorEnd})`,
          boxShadow: `0 0 8px ${color}50`,
          transition: 'width 1s cubic-bezier(0.4,0,0.2,1)',
        }}
      />
    </div>
  )
}

// ── Trend indicator ───────────────────────────────────────────────────────────

function TrendBadge({ pct }: { pct: number }) {
  if (pct >= 50) return (
    <span className="flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
      style={{ background: 'rgba(52,211,153,0.12)', color: '#34D399', border: '1px solid rgba(52,211,153,0.2)' }}>
      <ArrowUp size={10} /> On track
    </span>
  )
  if (pct >= 10) return (
    <span className="flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
      style={{ background: 'rgba(251,191,36,0.12)', color: '#FBBF24', border: '1px solid rgba(251,191,36,0.2)' }}>
      <Minus size={10} /> Stagnant
    </span>
  )
  return (
    <span className="flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full"
      style={{ background: 'rgba(248,113,113,0.12)', color: '#F87171', border: '1px solid rgba(248,113,113,0.2)' }}>
      <ArrowUp size={10} className="rotate-180" /> Needs work
    </span>
  )
}

// ── Course card ───────────────────────────────────────────────────────────────

function CourseDetailCard({ course, onTopicTap }: {
  course: CourseProgress
  onTopicTap: (courseName: string, topicTitle: string) => void
}) {
  const [open, setOpen] = useState(false)
  const pct = course.progressPercent ?? (course.totalTopics > 0 ? Math.round((course.completedTopics / course.totalTopics) * 100) : 0)
  const remaining = (course.totalTopics ?? 0) - (course.completedTopics ?? 0)

  const stripeColor =
    pct >= 100 ? '#7C5CFC' :
    pct >= 70  ? '#34D399' :
    pct >= 30  ? '#FBBF24' : '#F87171'

  const pctColor =
    pct >= 70  ? '#34D399' :
    pct >= 30  ? '#FBBF24' : '#F87171'

  return (
    <div
      className="rounded-lg overflow-hidden relative transition-all duration-300"
      style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
    >
      {/* Left colored accent */}
      <div className="absolute left-0 top-0 bottom-0 w-0.75 rounded-l-2xl" style={{ background: stripeColor }} />

      <button
        className="w-full flex items-start gap-4 p-4 pl-6 text-left transition-colors"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        style={{ background: open ? 'var(--bg-elevated)' : 'transparent' }}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>{course.name}</p>
            <span className="text-sm font-bold shrink-0" style={{ color: pctColor }}>{pct}%</span>
          </div>
          <div className="flex items-center justify-between mb-3">
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {course.code}{course.teacher && ` · ${course.teacher}`}{course.credits && ` · ${course.credits} cr`}
            </p>
            <TrendBadge pct={pct} />
          </div>
          <ProgressBar pct={pct} />
          <p className="text-[11px] mt-2" style={{ color: 'var(--text-muted)' }}>
            {course.completedTopics}/{course.totalTopics} topics complete{remaining > 0 && ` · ${remaining} remaining`}
          </p>
        </div>
        <ChevronDown
          size={15}
          className="shrink-0 mt-1 transition-transform duration-300"
          style={{ color: 'var(--text-muted)', transform: open ? 'rotate(180deg)' : 'none' }}
        />
      </button>

      {open && course.topics && course.topics.length > 0 && (
        <div className="px-5 pb-4 pt-3" style={{ borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
          <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-muted)' }}>
            Topics — tap incomplete to ask Framer
          </p>
          <ul className="flex flex-col gap-1.5">
            {course.topics.map((t) => (
              <li key={t.id}>
                <button
                  onClick={() => !t.completed && onTopicTap(course.name, t.title)}
                  disabled={t.completed}
                  className="w-full flex items-center gap-3 text-left rounded-xl px-3 py-2 transition-all"
                  style={{
                    background: t.completed ? 'transparent' : undefined,
                    border: t.completed ? 'none' : '1px solid transparent',
                  }}
                  onMouseEnter={(e) => {
                    if (!t.completed) {
                      (e.currentTarget as HTMLElement).style.background = 'rgba(124,92,252,0.08)'
                      ;(e.currentTarget as HTMLElement).style.borderColor = 'rgba(124,92,252,0.2)'
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!t.completed) {
                      (e.currentTarget as HTMLElement).style.background = 'transparent'
                      ;(e.currentTarget as HTMLElement).style.borderColor = 'transparent'
                    }
                  }}
                >
                  {t.completed ? (
                    <span className="w-4 h-4 rounded-full flex items-center justify-center shrink-0" style={{ background: 'rgba(52,211,153,0.15)', border: '1px solid rgba(52,211,153,0.4)' }}>
                      <svg width="8" height="8" viewBox="0 0 8 8" fill="none"><path d="M1.5 4L3.2 5.7L6.5 2.5" stroke="#34D399" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    </span>
                  ) : (
                    <span className="w-4 h-4 rounded-full shrink-0" style={{ border: '1px solid var(--border-mid)' }} />
                  )}
                  <span className="text-sm flex-1 text-left"
                    style={{ color: t.completed ? 'var(--text-muted)' : 'var(--text-secondary)', textDecoration: t.completed ? 'line-through' : 'none' }}>
                    {t.title}
                  </span>
                  {!t.completed && (
                    <ArrowRight size={11} style={{ color: '#7C5CFC', opacity: 0.6 }} className="shrink-0" />
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

function ProgressSkeleton() {
  return (
    <div className="p-5 md:p-8 flex flex-col gap-4">
      <div className="h-28 rounded-lg skeleton" />
      {[...Array(5)].map((_, i) => (
        <div key={i} className="h-24 rounded-lg skeleton" />
      ))}
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ProgressPage() {
  const { ctx, loading, error, retry } = useStudentData()
  const router = useRouter()

  const overallPct = ctx?.courses && ctx.courses.length > 0
    ? Math.round(ctx.courses.reduce((sum, c) => sum + (c.progressPercent ?? (c.totalTopics > 0 ? (c.completedTopics / c.totalTopics) * 100 : 0)), 0) / ctx.courses.length)
    : 0

  function handleTopicTap(courseName: string, topicTitle: string) {
    const prompt = encodeURIComponent(`Explain the topic "${topicTitle}" from ${courseName}. Check my progress data and explain it at the right level for me.`)
    router.push(`/framer-agent/chat?prompt=${prompt}`)
  }

  const weakTopics = ctx?.agentMemory?.weakTopics ?? []

  return (
    <AppShell>
      {loading && <ProgressSkeleton />}

      {error && !loading && (
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 p-8 text-center">
          <AlertCircle className="w-8 h-8" style={{ color: '#F87171' }} />
          <p className="text-sm max-w-sm" style={{ color: 'var(--text-secondary)' }}>{error}</p>
          <button onClick={retry}
            className="text-sm font-semibold px-5 py-2.5 rounded-xl transition-all hover:opacity-90"
            style={{ background: 'linear-gradient(135deg,#7C5CFC,#4F8EF7)', color: '#fff' }}>
            Retry
          </button>
        </div>
      )}

      {ctx && !loading && (
        <div className="p-5 md:p-8 flex flex-col gap-6 pb-28 md:pb-10">

          {/* Hero */}
          <PageHero
            Icon={BarChart2}
            eyebrow="Syllabus"
            title="Progress Tracker"
            description={`${ctx.courses?.length ?? 0} courses this semester — click any course to drill into topics.`}
            accentColor="cyan"
            stats={
              <>
                <StatPill value={`${overallPct}%`} label="Overall" valueColor="#34D399" />
                <StatPill value={ctx.courses?.filter(c => (c.progressPercent ?? 0) >= 70).length ?? 0} label="On Track" valueColor="#67E8F9" />
                <StatPill value={ctx.courses?.filter(c => (c.progressPercent ?? 0) < 30).length ?? 0} label="At Risk" valueColor="#F87171" />
              </>
            }
          />

          {/* Overall bar */}
          <ProgressBar pct={overallPct} height={8} />

          {/* Weak topics */}
          {weakTopics.length > 0 && (
            <section>
              <h2 className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-muted)' }}>
                Flagged Weak Topics
              </h2>
              <div className="rounded-lg p-4" style={{ background: 'var(--bg-card)', border: '1px solid rgba(251,191,36,0.2)' }}>
                <p className="text-xs mb-3" style={{ color: 'var(--text-muted)' }}>Topics you struggled with — tap to review with a different approach:</p>
                <ul className="flex flex-wrap gap-2">
                  {weakTopics.map((topic) => (
                    <li key={topic}>
                      <button
                        onClick={() => router.push(`/framer-agent/chat?prompt=${encodeURIComponent(`Explain "${topic}" again — I found it difficult. Try a different approach or analogy.`)}`)}
                        className="text-xs font-semibold rounded-full px-3 py-1.5 transition-all hover:opacity-90"
                        style={{ background: 'rgba(251,191,36,0.12)', color: '#FCD34D', border: '1px solid rgba(251,191,36,0.25)' }}
                      >
                        {topic}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {/* Course cards */}
          {ctx.courses && ctx.courses.length > 0 ? (
            <div className="flex flex-col gap-3">
              {[...ctx.courses]
                .sort((a, b) => (a.progressPercent ?? 0) - (b.progressPercent ?? 0))
                .map((course) => (
                  <CourseDetailCard key={course.id} course={course} onTopicTap={handleTopicTap} />
                ))}
            </div>
          ) : (
            <p className="text-sm text-center py-12" style={{ color: 'var(--text-muted)' }}>
              No course progress data available yet.
            </p>
          )}

        </div>
      )}
    </AppShell>
  )
}
