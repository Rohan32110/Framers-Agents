'use client'

import { useState } from 'react'
import { ChevronRight, ChevronLeft } from 'lucide-react'
import type { CourseProgress } from '@/lib/framedit-api'

interface TopicPickerProps {
  courses: CourseProgress[]
  onSelect: (courseName: string, topicTitle: string) => void
}

export function TopicPicker({ courses, onSelect }: TopicPickerProps) {
  const [selectedCourse, setSelectedCourse] = useState<CourseProgress | null>(null)

  if (selectedCourse) {
    const topics = selectedCourse.topics ?? []
    return (
      <div className="bg-[#1A1A2E] border border-white/8 rounded-lg p-4 flex flex-col gap-3">
        <button
          onClick={() => setSelectedCourse(null)}
          className="flex items-center gap-1.5 text-xs text-[#8B8BA0] hover:text-white transition-colors"
        >
          <ChevronLeft size={13} />
          Back to courses
        </button>
        <p className="text-white text-sm font-semibold">{selectedCourse.name}</p>
        <p className="text-[#8B8BA0] text-xs">Tap a topic to explain it:</p>
        <ul className="flex flex-col gap-2">
          {topics.map((t) => (
            <li key={t.id}>
              <button
                onClick={() => onSelect(selectedCourse.name, t.title)}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border border-white/8 hover:border-sky-accent/40 hover:bg-sky-accent/5 transition-colors text-left"
              >
                <span
                  className={`shrink-0 w-4 h-4 rounded-full border flex items-center justify-center text-[10px] ${
                    t.completed
                      ? 'bg-muted-foreground/20 border-border/40 text-foreground'
                      : 'border-white/20 text-transparent'
                  }`}
                >
                  {t.completed ? '✓' : ''}
                </span>
                <span className={`text-sm ${t.completed ? 'text-[#8B8BA0]' : 'text-white'}`}>
                  {t.title}
                </span>
                <ChevronRight size={13} className="text-[#8B8BA0] ml-auto shrink-0" />
              </button>
            </li>
          ))}
          {topics.length === 0 && (
            <p className="text-[#8B8BA0] text-xs py-2">No topics available for this course.</p>
          )}
        </ul>
      </div>
    )
  }

  return (
    <div className="bg-[#1A1A2E] border border-white/8 rounded-lg p-4 flex flex-col gap-3">
      <p className="text-white text-sm font-semibold">Pick a course:</p>
      <ul className="flex flex-col gap-2">
        {courses.map((c) => {
          const pct = c.progressPercent ?? 0
          const color = pct >= 70 ? 'var(--accent-sky)' : pct >= 30 ? 'var(--accent-sky)' : 'var(--accent-sky)'
          return (
            <li key={c.id}>
              <button
                onClick={() => setSelectedCourse(c)}
                className="w-full flex items-center gap-3 px-3 py-3 rounded-xl border border-white/8 hover:border-sky-accent/40 hover:bg-sky-accent/5 transition-colors text-left"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-white text-sm font-medium truncate">{c.name}</p>
                  <p className="text-[#8B8BA0] text-xs">{c.code}</p>
                </div>
                <div className="shrink-0 flex flex-col items-end gap-1">
                  <p className="text-xs font-bold" style={{ color }}>{pct}%</p>
                  <div className="w-16 h-1 bg-white/5 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: color }}
                    />
                  </div>
                </div>
                <ChevronRight size={13} className="text-[#8B8BA0] shrink-0" />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
