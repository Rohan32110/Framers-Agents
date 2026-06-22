'use client'

import { useState } from 'react'
import { ChevronDown, ChevronUp, AlertCircle, ArrowUp, ArrowRight, Minus } from 'lucide-react'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import { useRouter } from 'next/navigation'
import type { CourseProgress } from '@/lib/framedit-api'

function ProgressBar({ pct }: { pct: number }) {
  const color = pct >= 70 ? '#10B981' : pct >= 30 ? '#F59E0B' : '#EF4444'
  return (
    <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
      <div
        className="h-full rounded-full transition-all duration-700"
        style={{ width: `${pct}%`, backgroundColor: color }}
      />
    </div>
  )
}

// Simulated trend: >50% = up, 10-50% = stagnant, <10% = down
function TrendIndicator({ pct }: { pct: number }) {
  if (pct >= 50) {
    return (
      <span className="flex items-center gap-1 text-emerald-400 text-xs">
        <ArrowUp size={11} />
        On track
      </span>
    )
  }
  if (pct >= 10) {
    return (
      <span className="flex items-center gap-1 text-amber-400 text-xs">
        <Minus size={11} />
        Stagnant
      </span>
    )
  }
  return (
    <span className="flex items-center gap-1 text-red-400 text-xs">
      <ArrowUp size={11} className="rotate-180" />
      Needs work
    </span>
  )
}

function CourseDetailCard({
  course,
  onTopicTap,
}: {
  course: CourseProgress
  onTopicTap: (courseName: string, topicTitle: string) => void
}) {
  const [open, setOpen] = useState(false)
  const pct =
    course.progressPercent ??
    (course.totalTopics > 0 ? Math.round((course.completedTopics / course.totalTopics) * 100) : 0)
  const remaining = (course.totalTopics ?? 0) - (course.completedTopics ?? 0)
  const color = pct >= 70 ? 'text-emerald-400' : pct >= 30 ? 'text-amber-400' : 'text-red-400'

  return (
    <div className="bg-white border border-border rounded-2xl overflow-hidden card-shadow">
      <button
        className="w-full flex items-start gap-4 p-5 text-left hover:bg-muted/30 transition-colors"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <p className="text-foreground font-semibold text-sm truncate">{course.name}</p>
            <span className={`text-sm font-bold shrink-0 ${color}`}>{pct}%</span>
          </div>
          <div className="flex items-center justify-between mb-3">
            <p className="text-muted-foreground text-xs">
              {course.code}
              {course.teacher && ` · ${course.teacher}`}
              {course.credits && ` · ${course.credits} credits`}
            </p>
            <TrendIndicator pct={pct} />
          </div>
          <ProgressBar pct={pct} />
          <p className="text-muted-foreground text-xs mt-2">
            {course.completedTopics}/{course.totalTopics} topics complete
            {remaining > 0 && ` · ${remaining} left`}
          </p>
        </div>
        <div className="shrink-0 mt-1 text-muted-foreground">
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </div>
      </button>

      {open && course.topics && course.topics.length > 0 && (
        <div className="border-t border-border px-5 pb-4 pt-3 bg-muted/20">
          <p className="text-muted-foreground text-xs uppercase tracking-wide mb-3 font-medium">Topics — tap incomplete to explain</p>
          <ul className="flex flex-col gap-2">
            {course.topics.map((t) => (
              <li key={t.id}>
                <button
                  onClick={() => !t.completed && onTopicTap(course.name, t.title)}
                  disabled={t.completed}
                  className={`w-full flex items-center gap-3 text-left rounded-xl px-3 py-2 transition-colors ${
                    t.completed
                      ? 'cursor-default'
                      : 'hover:bg-primary/5 hover:border-primary/20 border border-transparent'
                  }`}
                  aria-label={t.completed ? t.title : `Explain ${t.title}`}
                >
                  <span
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 text-[10px] ${
                      t.completed
                        ? 'bg-emerald-100 border-emerald-300 text-emerald-700'
                        : 'border-border text-transparent'
                    }`}
                  >
                    {t.completed ? '✓' : ''}
                  </span>
                  <span className={`text-sm flex-1 ${t.completed ? 'text-muted-foreground line-through' : 'text-foreground'}`}>
                    {t.title}
                  </span>
                  {!t.completed && (
                    <ArrowRight size={12} className="text-primary/50 shrink-0" />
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

function ProgressSkeleton() {
  return (
    <div className="p-5 md:p-8 flex flex-col gap-4">
      <div className="h-7 w-40 bg-muted rounded-lg animate-pulse mb-4" />
      {[...Array(5)].map((_, i) => (
        <div key={i} className="h-28 bg-muted rounded-2xl animate-pulse" />
      ))}
    </div>
  )
}

export default function ProgressPage() {
  const { ctx, loading, error, retry } = useStudentData()
  const router = useRouter()

  const overallPct =
    ctx?.courses && ctx.courses.length > 0
      ? Math.round(
          ctx.courses.reduce(
            (sum, c) =>
              sum +
              (c.progressPercent ??
                (c.totalTopics > 0 ? (c.completedTopics / c.totalTopics) * 100 : 0)),
            0
          ) / ctx.courses.length
        )
      : 0

  // Tapping an incomplete topic navigates to chat with the explain prompt
  function handleTopicTap(courseName: string, topicTitle: string) {
    const prompt = encodeURIComponent(
      `Explain the topic "${topicTitle}" from ${courseName}. Check my progress data and explain it at the right level for me.`
    )
    router.push(`/framer-agent/chat?prompt=${prompt}`)
  }

  // Weak topics from agent memory
  const weakTopics = ctx?.agentMemory?.weakTopics ?? []

  return (
    <AppShell>
      {loading && <ProgressSkeleton />}

      {error && !loading && (
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 p-8 text-center">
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
        <div className="p-5 md:p-8 flex flex-col gap-6 pb-28 md:pb-10">

          {/* Header */}
          <header className="flex items-end justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-foreground">Syllabus Progress</h1>
              <p className="text-muted-foreground text-sm mt-1">
                {ctx.courses?.length ?? 0} courses this semester
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-3xl font-bold text-foreground">{overallPct}%</p>
              <p className="text-muted-foreground text-xs">Overall</p>
            </div>
          </header>

          {/* Overall progress bar */}
          <ProgressBar pct={overallPct} />

          {/* Weak topics section */}
          {weakTopics.length > 0 && (
            <section>
              <h2 className="text-foreground font-semibold text-base mb-3">Weak Topics</h2>
              <div className="bg-white border border-amber-200 rounded-2xl p-4 card-shadow">
                <p className="text-muted-foreground text-xs mb-3">Topics you found difficult — tap to review:</p>
                <ul className="flex flex-wrap gap-2">
                  {weakTopics.map((topic) => (
                    <li key={topic}>
                      <button
                        onClick={() =>
                          router.push(
                            `/framer-agent/chat?prompt=${encodeURIComponent(
                              `Explain "${topic}" again — I found it difficult before. Try a different approach or analogy.`
                            )}`
                          )
                        }
                        className="text-xs text-amber-700 border border-amber-200 bg-amber-50 rounded-full px-3 py-1.5 hover:bg-amber-100 transition-colors"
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
            <div className="flex flex-col gap-3 mt-2">
              {[...ctx.courses]
                .sort((a, b) => (a.progressPercent ?? 0) - (b.progressPercent ?? 0))
                .map((course) => (
                  <CourseDetailCard
                    key={course.id}
                    course={course}
                    onTopicTap={handleTopicTap}
                  />
                ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm text-center py-12">
              No course progress data available yet.
            </p>
          )}
        </div>
      )}
    </AppShell>
  )
}
