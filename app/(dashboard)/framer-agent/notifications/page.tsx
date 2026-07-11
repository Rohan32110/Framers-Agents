'use client'
export const dynamic = 'force-dynamic'

import { useState, useEffect } from 'react'
import { AlertCircle, AlertTriangle, Zap, CheckCircle2, BookOpen, Calendar, ArrowRight, Clock, Bell } from 'lucide-react'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import { PageHero, StatPill } from '@/components/framer-agent/page-hero'
import { computeAlerts } from '@/components/framer-agent/risk-alert'
import { useRouter } from 'next/navigation'
import type { UpcomingEvent } from '@/lib/framedit-api'

function findCrunch(events: UpcomingEvent[]): UpcomingEvent[] {
  const upcoming = events.filter((e) => e.eventType !== 'holiday' && e.daysUntil <= 14)
  let crunch: UpcomingEvent[] = []
  for (let i = 0; i < upcoming.length; i++) {
    const window = upcoming.filter((e) => Math.abs(e.daysUntil - upcoming[i].daysUntil) <= 3)
    if (window.length >= 2 && window.length > crunch.length) crunch = window
  }
  return crunch
}

function timeAgo(daysUntil: number): string {
  if (daysUntil === 0) return 'Today'
  if (daysUntil === 1) return 'Tomorrow'
  if (daysUntil < 0) return `${Math.abs(daysUntil)}d ago`
  return `In ${daysUntil} days`
}

// ── Alert card ────────────────────────────────────────────────────────────────

function AlertCard({ level, label, message, sub, icon: Icon, action, onAction, index }: {
  level: 'red' | 'amber' | 'blue'
  label: string; message: string; sub?: string
  icon: React.ElementType; action?: string; onAction?: () => void; index: number
}) {
  const palette = {
    red:   { glow: 'rgba(248,113,113,0.12)', border: 'rgba(248,113,113,0.22)', icon: '#F87171', iconBg: 'rgba(248,113,113,0.1)', label: '#FCA5A5', stripe: '#F87171', btn: 'rgba(248,113,113,0.12)', btnText: '#FCA5A5' },
    amber: { glow: 'rgba(251,191,36,0.10)',  border: 'rgba(251,191,36,0.22)',  icon: '#FBBF24', iconBg: 'rgba(251,191,36,0.1)',  label: '#FCD34D', stripe: '#FBBF24', btn: 'rgba(251,191,36,0.12)',  btnText: '#FCD34D' },
    blue:  { glow: 'rgba(79,142,247,0.10)',  border: 'rgba(79,142,247,0.22)',  icon: '#4F8EF7', iconBg: 'rgba(79,142,247,0.1)',  label: '#93C5FD', stripe: '#4F8EF7', btn: 'rgba(79,142,247,0.12)',  btnText: '#93C5FD' },
  }[level]

  return (
    <div className="relative overflow-hidden flex items-start gap-4 p-4 rounded-lg transition-all duration-200 hover:-translate-y-0.5"
      style={{ background: 'var(--bg-card)', border: `1px solid ${palette.border}`, boxShadow: `0 4px 20px ${palette.glow}`, animationDelay: `${index * 60}ms` }}>
      {/* Left stripe */}
      <div className="absolute left-0 top-3 bottom-3 w-0.75 rounded-r-full" style={{ background: palette.stripe }} />

      <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ml-2"
        style={{ background: palette.iconBg, border: `1px solid ${palette.border}` }}>
        <Icon size={16} style={{ color: palette.icon }} />
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-widest mb-0.5" style={{ color: palette.label }}>{label}</p>
        <p className="text-sm font-medium leading-snug" style={{ color: 'var(--text-primary)' }}>{message}</p>
        {sub && <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>{sub}</p>}
      </div>

      {action && onAction && (
        <button onClick={onAction}
          className="shrink-0 flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg transition-all hover:opacity-90"
          style={{ background: palette.btn, color: palette.btnText, border: `1px solid ${palette.border}` }}>
          {action}<ArrowRight size={11} />
        </button>
      )}
    </div>
  )
}


// ── Page ──────────────────────────────────────────────────────────────────────

export default function NotificationsPage() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const { ctx, loading, error, retry } = useStudentData()
  const router = useRouter()

  if (!mounted) return <div className="min-h-screen" style={{ background: 'var(--bg-base)' }} />

  const alerts = ctx ? computeAlerts(ctx) : []
  const crunch = ctx ? findCrunch(ctx.upcomingEvents ?? []) : []
  const urgent   = alerts.filter((a) => a.level === 'red')
  const reminders = alerts.filter((a) => a.level !== 'red')
  const total = alerts.length + (crunch.length >= 2 ? 1 : 0)

  const upcomingExams = (ctx?.upcomingEvents ?? [])
    .filter((e) => (e.eventType === 'exam' || e.eventType === 'ct') && e.daysUntil <= 14 && e.daysUntil >= 0)
    .sort((a, b) => a.daysUntil - b.daysUntil)
    .slice(0, 4)

  return (
    <AppShell>
      <div className="p-5 md:p-8 flex flex-col gap-6 pb-28 md:pb-10">

        {/* Hero */}
        <PageHero
          Icon={Bell}
          eyebrow="Alerts"
          title="Notifications"
          description="Framer watches your courses, exams, and progress 24/7 and flags what needs attention right here."
          accentColor="violet"
          stats={
            <>
              <StatPill value={urgent.length} label="Urgent" valueColor="#F87171" />
              <StatPill value={reminders.length} label="Reminders" valueColor="#FBBF24" />
              <StatPill value={upcomingExams.length} label="Exams Soon" valueColor="#A78BFA" />
            </>
          }
        />

        {/* Content */}
        <div className="flex flex-col gap-6">

          {loading && (
            <div className="flex flex-col gap-3">
              {[...Array(4)].map((_, i) => <div key={i} className="h-16 rounded-lg skeleton" />)}
            </div>
          )}

          {error && !loading && (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <AlertCircle className="w-7 h-7" style={{ color: '#F87171' }} />
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{error}</p>
              <button onClick={retry} className="text-sm font-semibold" style={{ color: '#7C5CFC' }}>Retry</button>
            </div>
          )}

          {ctx && !loading && (
            <>
              {total === 0 && (
                <div className="flex flex-col items-center gap-4 py-16 text-center">
                  <div className="w-14 h-14 rounded-lg flex items-center justify-center"
                    style={{ background: 'rgba(52,211,153,0.12)', border: '1px solid rgba(52,211,153,0.25)' }}>
                    <CheckCircle2 size={24} style={{ color: '#34D399' }} />
                  </div>
                  <p className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>All clear!</p>
                  <p className="text-sm max-w-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    No urgent exams, untouched courses, or heavy weeks right now. Framer will flag anything that needs attention here.
                  </p>
                </div>
              )}

              {upcomingExams.length > 0 && (
                <section>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-muted)' }}>Upcoming exams & tests</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {upcomingExams.map((e) => {
                      const isUrgent = e.daysUntil <= 3
                      return (
                        <div key={e.id} className="rounded-lg p-3 flex flex-col gap-1.5"
                          style={{
                            background: isUrgent ? 'rgba(248,113,113,0.07)' : 'var(--bg-card)',
                            border: isUrgent ? '1px solid rgba(248,113,113,0.2)' : '1px solid var(--border)',
                          }}>
                          <div className="flex items-center gap-1.5">
                            <Calendar size={11} style={{ color: isUrgent ? '#F87171' : '#7C5CFC' }} />
                            <span className="text-[10px] font-bold uppercase tracking-wide" style={{ color: isUrgent ? '#FCA5A5' : '#A78BFA' }}>
                              {e.eventType === 'ct' ? 'Class Test' : 'Exam'}
                            </span>
                          </div>
                          <p className="text-xs font-semibold leading-tight line-clamp-2" style={{ color: 'var(--text-primary)' }}>{e.description}</p>
                          <div className="flex items-center gap-1 mt-auto">
                            <Clock size={10} style={{ color: 'var(--text-muted)' }} />
                            <span className="text-[11px] font-semibold" style={{ color: isUrgent ? '#F87171' : 'var(--text-secondary)' }}>
                              {timeAgo(e.daysUntil)}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              {urgent.length > 0 && (
                <section>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-muted)' }}>Urgent — act now</p>
                  <div className="flex flex-col gap-2.5">
                    {urgent.map((alert, i) => (
                      <AlertCard key={alert.id} level="red" label="Urgent" message={alert.message} icon={AlertCircle}
                        action="Study now" onAction={() => router.push('/framer-agent/chat?prompt=' + encodeURIComponent(alert.message))} index={i} />
                    ))}
                  </div>
                </section>
              )}

              {crunch.length >= 2 && (
                <section>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-muted)' }}>Schedule warning</p>
                  <AlertCard level="blue" label="Heavy week"
                    message={`${crunch.length} events clustered: ${crunch.map((e) => e.description.split(' ')[0]).join(', ')} and more.`}
                    sub="Multiple exams/tests within a few days. Framer has adjusted your study plan to front-load preparation."
                    icon={Zap} action="See plan" onAction={() => router.push('/framer-agent')} index={0} />
                </section>
              )}

              {reminders.length > 0 && (
                <section>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: 'var(--text-muted)' }}>Reminders</p>
                  <div className="flex flex-col gap-2.5">
                    {reminders.map((alert, i) => (
                      <AlertCard key={alert.id} level="amber" label="Reminder" message={alert.message}
                        icon={alert.message.includes('not started') ? BookOpen : AlertTriangle}
                        action="Get started"
                        onAction={() => router.push('/framer-agent/chat?prompt=' + encodeURIComponent(`Help me get started with ${alert.message.split('(')[0].replace('You have not started ', '')}`))}
                        index={i} />
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </AppShell>
  )
}
