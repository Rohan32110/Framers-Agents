'use client'

import { useState } from 'react'
import { X, AlertTriangle, AlertCircle } from 'lucide-react'
import type { StudentContext } from '@/lib/framedit-api'

interface RiskAlertProps {
  ctx: StudentContext
}

interface Alert {
  id: string
  level: 'red' | 'amber'
  message: string
}

export function RiskAlert({ ctx }: RiskAlertProps) {
  const alerts: Alert[] = []

  // RED: exam in <=3 days AND course progress < 50%
  const events = ctx.upcomingEvents ?? []
  const courses = ctx.courses ?? []

  events
    .filter((e) => (e.eventType === 'exam' || e.eventType === 'ct') && e.daysUntil <= 3)
    .forEach((e) => {
      const desc = e.description.toLowerCase()
      const course = courses.find(
        (c) =>
          desc.includes(c.code.toLowerCase()) ||
          desc.includes(c.name.toLowerCase().split(' ')[0])
      )
      const pct = course?.progressPercent ?? 100
      if (pct < 50) {
        const dayLabel = e.daysUntil === 0 ? 'today' : e.daysUntil === 1 ? 'tomorrow' : `in ${e.daysUntil} days`
        alerts.push({
          id: `exam-${e.id}`,
          level: 'red',
          message: `${e.description} is ${dayLabel} and you are only ${pct}% through the syllabus.`,
        })
      }
    })

  // AMBER: any course with 0% progress
  courses
    .filter((c) => c.totalTopics > 0 && (c.progressPercent ?? 0) === 0)
    .forEach((c) => {
      alerts.push({
        id: `zero-${c.id}`,
        level: 'amber',
        message: `You have not started ${c.name} (${c.code}) yet — 0% complete.`,
      })
    })

  const [dismissed, setDismissed] = useState<Set<string>>(new Set())

  const visible = alerts.filter((a) => !dismissed.has(a.id))
  if (visible.length === 0) return null

  return (
    <div className="flex flex-col gap-2">
      {visible.map((alert) => {
        const isRed = alert.level === 'red'
        return (
          <div
            key={alert.id}
            className={`flex items-start gap-3 px-4 py-3 rounded-xl border ${
              isRed
                ? 'bg-red-500/10 border-red-500/25 text-red-300'
                : 'bg-amber-500/10 border-amber-500/25 text-amber-300'
            }`}
            role="alert"
          >
            <div className="shrink-0 mt-0.5">
              {isRed ? (
                <AlertCircle size={15} className="text-red-400" />
              ) : (
                <AlertTriangle size={15} className="text-amber-400" />
              )}
            </div>
            <p className="text-sm flex-1 leading-snug">{alert.message}</p>
            <button
              onClick={() => setDismissed((prev) => new Set([...prev, alert.id]))}
              className="shrink-0 opacity-60 hover:opacity-100 transition-opacity"
              aria-label="Dismiss alert"
            >
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
