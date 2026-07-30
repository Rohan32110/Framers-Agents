'use client'

import { useState } from 'react'
import { AlertCircle, Clock, BookOpen, ArrowRight } from 'lucide-react'
import { daysUntilDate } from '@/lib/utils'
interface UrgentExam {
  course: string
  date: string
  topics: string[]
}

interface LowProgressCourse {
  course: string
  completed: number
  total: number
}

interface MorningCardProps {
  firstName: string
  urgentExams: UrgentExam[]
  lowProgressCourses: LowProgressCourse[]
  onDismiss: () => void
}

const itemStyles = {
  red: {
    bg: 'bg-[#FEF2F2]',
    border: 'border-sky-accent',
    icon: <AlertCircle className="w-4 h-4 text-sky-accent" />,
    title: 'text-sky-accent',
  },
  amber: {
    bg: 'bg-[#FFFBEB]',
    border: 'border-sky-accent',
    icon: <Clock className="w-4 h-4 text-sky-accent" />,
    title: 'text-sky-accent',
  },
  blue: {
    bg: 'bg-[#EEF0FF]',
    border: 'border-[#C7D2FE]',
    icon: <BookOpen className="w-4 h-4 text-sky-accent" />,
    title: 'text-sky-accent',
  },
}

export function MorningCard({ firstName, urgentExams, lowProgressCourses, onDismiss }: MorningCardProps) {
  const [dismissed, setDismissed] = useState(false)

  if (dismissed) return null

  const items: Array<{ variant: 'red' | 'amber' | 'blue'; title: string; detail: string }> = []

  if (urgentExams.length > 0) {
    const next = urgentExams[0]
    const daysUntil = daysUntilDate(next.date)
    items.push({
      variant: 'red',
      title: 'Exam coming up',
      detail: `${next.course} — ${daysUntil <= 0 ? 'today' : daysUntil === 1 ? 'tomorrow' : `in ${daysUntil} days`}`,
    })
  }

  if (lowProgressCourses.length > 0) {
    const c = lowProgressCourses[0]
    const pct = c.total > 0 ? Math.round((c.completed / c.total) * 100) : 0
    items.push({
      variant: 'blue',
      title: 'Study suggestion',
      detail: `${c.course} needs attention — only ${pct}% done`,
    })
  }

  if (items.length === 0) {
    items.push({
      variant: 'blue',
      title: 'Looking good!',
      detail: 'No urgent deadlines — great time to get ahead on your syllabus.',
    })
  }

  const handleDismiss = () => {
    setDismissed(true)
    onDismiss()
  }

  return (
    <div className="mb-4 rounded-lg border border-[#E8E8EC] bg-white overflow-hidden shadow-sm">
      {/* Header */}
      <div className="px-4 pt-4 pb-3 border-b border-[#E8E8EC] bg-[#F7F7F8]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-sky-accent flex items-center justify-center shrink-0">
            <span className="text-white text-sm" aria-hidden="true">☀️</span>
          </div>
          <div>
            <p className="text-[14px] font-semibold text-[#0A0A0F] leading-tight">
              Good morning, {firstName}!
            </p>
            <p className="text-[12px] text-[#6B6B7A] leading-tight">
              {"Here's what needs your attention today"}
            </p>
          </div>
        </div>
      </div>

      {/* Urgency items */}
      <div className="p-3 space-y-2">
        {items.slice(0, 3).map((item, i) => {
          const style = itemStyles[item.variant]
          return (
            <div
              key={i}
              className={`flex items-start gap-3 p-3 rounded-xl border ${style.bg} ${style.border}`}
            >
              <div className="mt-0.5 shrink-0">{style.icon}</div>
              <div>
                <p className={`text-[13px] font-semibold ${style.title}`}>{item.title}</p>
                <p className="text-[12px] text-[#6B6B7A] mt-0.5">{item.detail}</p>
              </div>
            </div>
          )
        })}
      </div>

      {/* CTA */}
      <div className="px-3 pb-3">
        <button
          onClick={handleDismiss}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-sky-accent hover:bg-[#5A52E8] text-white text-[14px] font-medium transition-colors"
        >
          {"Let's go"} <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
