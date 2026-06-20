'use client'

import { useState } from 'react'
import { ChevronDown, ChevronUp, AlertCircle } from 'lucide-react'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import type { CourseProgress } from '@/lib/framedit-api'

function ProgressBar({ pct }: { pct: number }) {
  const color = pct >= 70 ? '#10B981' : pct >= 30 ? '#F59E0B' : '#EF4444'
  return (
    <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
      <div
        className="h-full rounded-full transition-all duration-700"
        style={{ width: `${pct}%`, backgroundColor: color }}
      />
    </div>
  )
}

function CourseDetailCard({ course }: { course: CourseProgress }) {
  const [open, setOpen] = useState(false)
  const pct =
    course.progressPercent ??
    (course.totalTopics > 0 ? Math.round((course.completedTopics / course.totalTopics) * 100) : 0)
  const remaining = (course.totalTopics ?? 0) - (course.completedTopics ?? 0)
  const color = pct >= 70 ? 'text-emerald-400' : pct >= 30 ? 'text-amber-400' : 'text-red-400'

  return (
    <div className="bg-[#1A1A2E] border border-white/8 rounded-2xl overflow-hidden">
      <button
        className="w-full flex items-start gap-4 p-5 text-left hover:bg-white/2 transition-colors"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <p className="text-white font-semibold text-sm truncate">{course.name}</p>
            <span className={`text-sm font-bold shrink-0 ${color}`}>{pct}%</span>
          </div>
          <p className="text-[#8B8BA0] text-xs mb-3">
            {course.code}
            {course.teacher && ` · ${course.teacher}`}
            {course.credits && ` · ${course.credits} credits`}
          </p>
          <ProgressBar pct={pct} />
          <p className="text-[#8B8BA0] text-xs mt-2">
            {course.completedTopics}/{course.totalTopics} topics complete
            {remaining > 0 && ` · ${remaining} left`}
          </p>
        </div>
        <div className="shrink-0 mt-1 text-[#8B8BA0]">
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </div>
      </button>

      {open && course.topics && course.topics.length > 0 && (
        <div className="border-t border-white/5 px-5 pb-4 pt-3">
          <p className="text-[#8B8BA0] text-xs uppercase tracking-wide mb-3">Topics</p>
          <ul className="flex flex-col gap-2">
            {course.topics.map((t) => (
              <li key={t.id} className="flex items-center gap-3">
                <span
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 text-[10px] ${
                    t.completed
                      ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                      : 'border-white/15 text-transparent'
                  }`}
                >
                  {t.completed ? '✓' : ''}
                </span>
                <span
                  className={`text-sm ${
                    t.completed ? 'text-[#8B8BA0] line-through' : 'text-white'
                  }`}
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

function ProgressSkeleton() {
  return (
    <div className="p-5 md:p-8 flex flex-col gap-4">
      <div className="h-7 w-40 bg-[#1A1A2E] rounded-lg animate-pulse mb-4" />
      {[...Array(5)].map((_, i) => (
        <div key={i} className="h-28 bg-[#1A1A2E] rounded-2xl animate-pulse" />
      ))}
    </div>
  )
}

export default function ProgressPage() {
  const { ctx, loading, error, retry } = useStudentData()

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

  return (
    <AppShell>
      {loading && <ProgressSkeleton />}

      {error && !loading && (
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 p-8 text-center">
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
        <div className="p-5 md:p-8 flex flex-col gap-6 pb-28 md:pb-10">
          {/* Header */}
          <header className="flex items-end justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-white">Syllabus Progress</h1>
              <p className="text-[#8B8BA0] text-sm mt-1">
                {ctx.courses?.length ?? 0} courses this semester
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-3xl font-bold text-white">{overallPct}%</p>
              <p className="text-[#8B8BA0] text-xs">Overall</p>
            </div>
          </header>

          {/* Overall progress bar */}
          <ProgressBar pct={overallPct} />

          {/* Course cards */}
          {ctx.courses && ctx.courses.length > 0 ? (
            <div className="flex flex-col gap-3 mt-2">
              {[...ctx.courses]
                .sort(
                  (a, b) =>
                    (a.progressPercent ?? 0) - (b.progressPercent ?? 0)
                )
                .map((course) => (
                  <CourseDetailCard key={course.id} course={course} />
                ))}
            </div>
          ) : (
            <p className="text-[#8B8BA0] text-sm text-center py-12">
              No course progress data available yet.
            </p>
          )}
        </div>
      )}
    </AppShell>
  )
}
