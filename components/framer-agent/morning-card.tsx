'use client'

import { useState } from 'react'
import type { UpcomingEvent, CourseContext } from '@/lib/agent/context'

interface MorningCardProps {
  firstName: string
  urgentEvents: UpcomingEvent[]
  lowProgressCourses: CourseContext[]
  onDismiss: () => void
}

function UrgencyItem({
  variant,
  children,
}: {
  variant: 'red' | 'amber' | 'blue'
  children: React.ReactNode
}) {
  const styles = {
    red: 'bg-red-500/10 border-red-500/30 text-red-300',
    amber: 'bg-amber-500/10 border-amber-500/30 text-amber-300',
    blue: 'bg-blue-500/10 border-blue-500/30 text-blue-300',
  }
  return (
    <div className={`rounded-xl border px-3 py-2.5 text-sm ${styles[variant]}`}>{children}</div>
  )
}

export function MorningCard({ firstName, urgentEvents, lowProgressCourses, onDismiss }: MorningCardProps) {
  const [dismissed, setDismissed] = useState(false)

  if (dismissed) return null

  const exams = urgentEvents.filter((e) => e.eventType === 'exam' || e.eventType === 'ct')
  const assignments = urgentEvents.filter((e) => e.eventType === 'assignment')

  // Build top 3 urgency items
  const urgencyItems: Array<{ variant: 'red' | 'amber' | 'blue'; content: string }> = []

  if (exams.length > 0) {
    const next = exams[0]
    urgencyItems.push({
      variant: 'red',
      content: `${next.eventType === 'ct' ? 'CT' : 'Exam'} in ${next.daysUntil} day${next.daysUntil !== 1 ? 's' : ''}: ${next.description}`,
    })
  }

  if (assignments.length > 0) {
    urgencyItems.push({
      variant: 'amber',
      content: `Assignment due in ${assignments[0].daysUntil} day${assignments[0].daysUntil !== 1 ? 's' : ''}: ${assignments[0].description}`,
    })
  }

  if (lowProgressCourses.length > 0) {
    urgencyItems.push({
      variant: 'amber',
      content: `${lowProgressCourses[0].code} is only ${lowProgressCourses[0].progressPercent}% complete — focus here today`,
    })
  }

  // Fill with a blue general item if needed
  if (urgencyItems.length < 3) {
    urgencyItems.push({
      variant: 'blue',
      content: urgentEvents.length === 0
        ? 'No urgent deadlines — great time to get ahead on your syllabus'
        : `${urgentEvents.length} event${urgentEvents.length !== 1 ? 's' : ''} coming up in the next 30 days`,
    })
  }

  const displayItems = urgencyItems.slice(0, 3)

  const handleDismiss = () => {
    setDismissed(true)
    onDismiss()
  }

  return (
    <div className="mx-4 mb-4 rounded-2xl border border-[#6C63FF]/40 bg-[#14141E] overflow-hidden shadow-lg shadow-[#6C63FF]/5">
      {/* Purple gradient top bar */}
      <div className="h-0.5 w-full bg-gradient-to-r from-[#6C63FF] via-[#9C8FFF] to-[#6C63FF]" />
      <div className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-lg" aria-hidden="true">☀️</span>
          <h2 className="text-white font-semibold text-sm">
            Good morning, {firstName}!
          </h2>
        </div>
        <p className="text-[#A0A0B0] text-xs mb-3">{"Here's what needs your attention today:"}</p>
        <div className="flex flex-col gap-2">
          {displayItems.map((item, i) => (
            <UrgencyItem key={i} variant={item.variant}>
              {item.content}
            </UrgencyItem>
          ))}
        </div>
        <button
          onClick={handleDismiss}
          className="mt-4 w-full flex items-center justify-center gap-2 bg-[#6C63FF] hover:bg-[#5A52E0] text-white text-sm font-medium py-2.5 rounded-xl transition-colors duration-200 active:scale-[0.98]"
        >
          {"Let's go"}
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
    </div>
  )
}
