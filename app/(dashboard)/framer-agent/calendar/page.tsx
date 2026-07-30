'use client'
export const dynamic = 'force-dynamic'

import { useState, useEffect } from 'react'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import {
  Calendar, AlertCircle, Plus, CheckCircle2, Clock,
  Zap, BookOpen, FileText, FlaskConical, ChevronRight,
  Mail, BarChart2, RefreshCw
} from 'lucide-react'
import type { UpcomingEvent, CourseProgress } from '@/lib/framedit-api'
import { buildSevenDayPlan } from '@/lib/agent/scheduler'
import { mergeExamOverrides, type ExamOverride } from '@/lib/agent/merge-context'
import { daysUntilDate } from '@/lib/utils'
import { useGoogleAuth } from '@/lib/google-auth'
import { PageHero, StatPill } from '@/components/framer-agent/page-hero'
import { useStudySettings } from '@/components/framer-agent/study-settings-provider'

// ── Types & helpers ───────────────────────────────────────────────────────────

function eventMeta(type: UpcomingEvent['eventType']) {
  switch (type) {
    case 'exam':       return { label: 'Exam',       color: 'var(--accent-sky)', calColor: '11', Icon: FlaskConical }
    case 'ct':         return { label: 'Class Test',  color: '#F97316', calColor: '6',  Icon: FileText }
    case 'assignment': return { label: 'Assignment',  color: '#3B82F6', calColor: '9',  Icon: BookOpen }
    default:           return { label: 'Holiday',     color: 'var(--accent-sky)', calColor: '2',  Icon: Calendar }
  }
}

interface CalEntry {
  id: string; summary: string; description: string
  startTime: string; endTime: string; colorId: string
  type: UpcomingEvent['eventType']; selected: boolean
}
interface CalSettings { studyHoursPerDay: number; preferredStartTime: string; examDateOverrides: ExamOverride[] }

function localToISO(local: string): string { return `${local}+06:00` }

function buildCalendarEntries(events: UpcomingEvent[], courses: CourseProgress[], settings: CalSettings | null): CalEntry[] {
  const entries: CalEntry[] = []
  const overrides = settings?.examDateOverrides ?? []
  const merged = mergeExamOverrides(events, overrides, courses)
  merged.forEach((e) => {
    // Skip holidays and PAST events — a passed exam shouldn't be pushed.
    if (e.eventType === 'holiday' || daysUntilDate(e.date) < 0) return
    const meta = eventMeta(e.eventType)
    const date = new Date(e.date)
    date.setHours(e.eventType === 'exam' ? 9 : 14, 0, 0, 0)
    const endDate = new Date(date)
    endDate.setHours(endDate.getHours() + (e.eventType === 'exam' ? 2 : 1))
    // Future exams/CTs are selected by default (real deadlines worth having).
    entries.push({ id: e.id, summary: `${meta.label}: ${e.description}`, description: 'Auto-added by Framer Agent.', startTime: date.toISOString(), endTime: endDate.toISOString(), colorId: meta.calColor, type: e.eventType, selected: true })
  })
  const plan = buildSevenDayPlan({ courses, events, overrides, studyHoursPerDay: settings?.studyHoursPerDay ?? 1.5, preferredStartTime: settings?.preferredStartTime ?? '09:00' })
  // We show the whole week for planning, but only TODAY's study blocks are
  // selected by default — pushing sends today's blocks (+ future exams above).
  const todayStr = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
  plan.forEach((day) => day.blocks.forEach((b, bi) => {
    entries.push({ id: `study-${day.date}-${b.courseCode}-${bi}`, summary: `Study: ${b.courseName}`, description: `Framer study block (${b.startLabel}–${b.endLabel}).\n${b.reason}\n\nFocus:\n${b.subtopics.map((s) => `• ${s}`).join('\n') || 'Continue from where you left off'}`, startTime: localToISO(b.startISO), endTime: localToISO(b.endISO), colorId: '9', type: 'assignment', selected: day.date === todayStr })
  }))
  return entries
}

// ── Event row ─────────────────────────────────────────────────────────────────

function EntryRow({ entry, onToggle, pushed }: { entry: CalEntry; onToggle: (id: string) => void; pushed: boolean }) {
  const { label, color, Icon } = eventMeta(entry.type)
  const date = new Date(entry.startTime)
  const isStudy = entry.id.startsWith('study-')
  const rowColor = isStudy ? 'var(--accent-sky)' : color

  return (
    <div className={`flex items-center gap-3 px-4 py-3 border-b last:border-0 transition-all ${pushed ? 'opacity-40' : 'hover:bg-white/2'}`}
      style={{ borderColor: 'var(--border)' }}>
      <button onClick={() => !pushed && onToggle(entry.id)} disabled={pushed}
        className="w-4 h-4 rounded flex items-center justify-center shrink-0 transition-all"
        style={{ background: entry.selected ? rowColor : 'transparent', border: `1.5px solid ${entry.selected ? rowColor : 'var(--border)'}` }}>
        {entry.selected && <CheckCircle2 size={9} color="white" />}
      </button>

      <div className="w-1.5 h-8 rounded-full shrink-0" style={{ background: rowColor }} />

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate" style={{ color: 'var(--foreground)' }}>{entry.summary}</p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
          <span className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
            {date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
          </span>
          <span className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
            {date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
          </span>
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
            style={{ background: `${rowColor}18`, color: rowColor }}>
            {isStudy ? 'Study block' : label}
          </span>
        </div>
      </div>

      <Icon size={13} className="shrink-0" style={{ color: rowColor }} />
    </div>
  )
}

// ── Google app cards ──────────────────────────────────────────────────────────

const GOOGLE_APPS = [
  { name: 'Google Calendar', color: '#1A73E8', live: true,  desc: 'Push study blocks, exams, and class tests with reminders', icon: Calendar },
  { name: 'Email Briefings', color: '#EA4335', live: true,  desc: 'Daily briefing at your chosen time — configure in Settings', icon: Mail },
  { name: 'Google Drive',    color: '#4285F4', live: false, desc: 'Upload syllabi and notes for AI analysis', icon: BookOpen },
  { name: 'Google Sheets',   color: '#0F9D58', live: false, desc: 'Study activity log, score tracking, grade trends', icon: BarChart2 },
  { name: 'Google Docs',     color: '#4285F4', live: false, desc: 'Essay coach feedback and AI-generated study packs', icon: FileText },
]

const AGENTIC_FEATURES = [
  { title: 'Deadline Brain',             desc: 'Reads syllabi PDFs, extracts deadlines, populates calendar automatically', active: false },
  { title: 'Smart Study Scheduler',      desc: 'Checks free windows in your calendar, builds a realistic weekly plan',     active: false },
  { title: 'Risk Detector',              desc: 'Notices subjects untouched for 5 days with exam in 3 — alerts you',        active: true  },
  { title: 'Morning Briefing',           desc: 'Every morning: what is due today, what to study, what is coming this week', active: true  },
  { title: 'Assignment Breakdown',       desc: 'Breaks big tasks into daily mini-deadlines with a subtask timeline',        active: false },
  { title: 'Performance Rebalancing',    desc: 'Low midterm score? Shifts more study time to that subject automatically',   active: false },
]

// ── Page ──────────────────────────────────────────────────────────────────────

export default function CalendarPage() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const { ctx, loading, error, retry, accessToken } = useStudentData()
  const { token, loading: authLoading, connect, disconnect } = useGoogleAuth(accessToken)
  const [entries, setEntries] = useState<CalEntry[]>([])
  const [pushing, setPushing] = useState(false)
  const [pushResult, setPushResult] = useState<{ created: number; failed: number; total: number } | null>(null)
  const [pushError, setPushError] = useState<string | null>(null)
  const [pushedIds, setPushedIds] = useState<Set<string>>(new Set())
  // Shared with Settings — exam overrides and hours stay in sync automatically.
  const { settings: calSettings } = useStudySettings()

  useEffect(() => {
    if (ctx) setEntries(buildCalendarEntries(ctx.upcomingEvents ?? [], ctx.courses ?? [], calSettings))
  }, [ctx, calSettings])

  function toggleEntry(id: string) { setEntries((p) => p.map((e) => e.id === id ? { ...e, selected: !e.selected } : e)) }

  async function pushToCalendar() {
    if (!token || !accessToken) return
    const selected = entries.filter((e) => e.selected && !pushedIds.has(e.id))
    if (selected.length === 0) return
    setPushing(true); setPushError(null)
    try {
      const res = await fetch('/api/agent/calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ events: selected.map(({ summary, description, startTime, endTime, colorId }) => ({ summary, description, startTime, endTime, colorId })), clientToken: token }),
      })
      const data = await res.json()
      if (!res.ok) { setPushError(data.detail || data.error || `Push failed (${res.status})`); return }
      const created = data.created ?? 0; const failed = data.failed ?? 0
      setPushResult({ created, failed, total: data.total ?? selected.length })
      if (created === 0 && failed > 0) {
        const firstErr = (data.results ?? []).find((r: { status: string; error?: string }) => r.status === 'error')?.error
        setPushError(firstErr ? `Google rejected events: ${firstErr}` : 'All events failed — try reconnecting.')
      }
      const newIds = new Set(pushedIds); selected.forEach((e) => newIds.add(e.id)); setPushedIds(newIds)
    } catch (err) { setPushError(err instanceof Error ? err.message : 'Push failed') }
    finally { setPushing(false) }
  }

  if (!mounted) return <div className="min-h-screen" style={{ background: 'var(--background)' }} />

  const selectedCount = entries.filter((e) => e.selected && !pushedIds.has(e.id)).length
  const examCount = entries.filter((e) => !e.id.startsWith('study-')).length
  const studyCount = entries.filter((e) => e.id.startsWith('study-')).length

  return (
    <AppShell>
      {/* Same wrapper every other dashboard page uses — no max-w, so content
          fills the width instead of hugging the left edge. */}
      <div className="p-5 md:p-8 flex flex-col gap-6 pb-28 md:pb-10">

        <PageHero
          eyebrow="Integrations"
          title="Google Integrations"
          description="Push your 7-day study plan and exam dates straight to Google Calendar. Connect once and Framer handles the rest."
          stats={
            <>
              <StatPill label="Google" value={token ? 'Connected' : 'Disconnected'} />
              <StatPill label="Events" value={entries.length} />
              <StatPill label="Exams" value={examCount} />
              <StatPill label="Study blocks" value={studyCount} />
            </>
          }
        />

        <div className="flex flex-col gap-6">

          {/* Google connection card */}
          <div className="rounded-lg overflow-hidden" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
            <div className="flex items-center gap-3 px-5 py-3.5" style={{ borderBottom: '1px solid var(--border)', background: 'var(--muted)' }}>
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                <Calendar size={13} style={{ color: 'var(--accent-sky)' }} />
              </div>
              <p className="text-sm font-semibold flex-1" style={{ color: 'var(--foreground)' }}>Google Account</p>
              {token && (
                <button onClick={disconnect} className="text-[11px] font-semibold px-2.5 py-1 rounded-lg transition-all hover:opacity-80"
                  style={{ background: 'var(--muted)', color: 'var(--accent-sky)', border: '1px solid var(--border)' }}>
                  Disconnect
                </button>
              )}
            </div>
            <div className="p-5">
              {token ? (
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="flex items-center gap-3 flex-1">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                      <CheckCircle2 size={16} style={{ color: 'var(--accent-sky)' }} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold" style={{ color: 'var(--accent-sky)' }}>Connected</p>
                      <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>Framer can push events to your Google Calendar</p>
                    </div>
                  </div>
                  <button onClick={connect} disabled={authLoading}
                    className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl transition-all hover:opacity-80 shrink-0"
                    style={{ background: 'rgba(255,255,255,0.06)', color: 'var(--muted-foreground)', border: '1px solid var(--border)' }}>
                    <RefreshCw size={12} className={authLoading ? 'animate-spin' : ''} /> Re-authorize
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  <div className="flex items-start gap-3 rounded-xl px-4 py-3.5"
                    style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                    <Zap size={15} style={{ color: 'var(--accent-sky)' }} className="shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>Connect Google Calendar to push events</p>
                      <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--muted-foreground)' }}>
                        Framer will add your exam dates, class tests, and study blocks directly to your calendar with reminders.
                      </p>
                    </div>
                  </div>
                  <button onClick={connect} disabled={authLoading}
                    className="flex items-center gap-3 w-full rounded-xl px-4 py-3.5 text-sm font-medium transition-all hover:opacity-90"
                    style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--foreground)' }}>
                    {authLoading
                      ? <div className="w-4 h-4 border border-white/20 border-t-white rounded-full animate-spin" />
                      : <svg width="18" height="18" viewBox="0 0 24 24" className="shrink-0">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                        </svg>}
                    <span className="flex-1">{authLoading ? 'Opening Google sign-in…' : 'Connect Google Account'}</span>
                    <ChevronRight size={14} style={{ color: 'var(--muted-foreground)' }} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Push to calendar */}
          <div className="rounded-lg overflow-hidden" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
            <div className="flex flex-wrap items-center gap-3 px-5 py-3.5" style={{ borderBottom: '1px solid var(--border)', background: 'var(--muted)' }}>
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                <Plus size={13} style={{ color: 'var(--accent-sky)' }} />
              </div>
              <p className="text-sm font-semibold flex-1" style={{ color: 'var(--foreground)' }}>Push to Google Calendar</p>
              <div className="flex items-center gap-2">
                {entries.length > 0 && (
                  <>
                    <button onClick={() => setEntries((p) => p.map((e) => ({ ...e, selected: true })))}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-lg" style={{ color: 'var(--accent-sky)' }}>
                      All
                    </button>
                    <button onClick={() => setEntries((p) => p.map((e) => ({ ...e, selected: false })))}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-lg" style={{ color: 'var(--muted-foreground)' }}>
                      None
                    </button>
                  </>
                )}
                <button onClick={pushToCalendar} disabled={!token || pushing || selectedCount === 0}
                  className="flex items-center gap-2 text-xs font-bold px-3.5 py-2 rounded-xl transition-all hover:opacity-90 disabled:opacity-40"
                  style={{ background: 'linear-gradient(135deg,var(--accent-sky),var(--accent-sky))', color: '#fff' }}>
                  {pushing
                    ? <><div className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" /> Adding…</>
                    : <><Plus size={13} /> Add {selectedCount} to Calendar</>}
                </button>
              </div>
            </div>

            <div className="p-5 flex flex-col gap-3">
              {pushResult && (
                <div className="flex items-center gap-3 rounded-xl px-4 py-3"
                  style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                  <CheckCircle2 size={15} style={{ color: 'var(--accent-sky)' }} className="shrink-0" />
                  <p className="text-sm font-medium" style={{ color: 'var(--accent-sky)' }}>
                    {pushResult.created} of {pushResult.total} events added
                    {pushResult.failed > 0 && <span style={{ color: 'var(--accent-sky)' }}> · {pushResult.failed} failed</span>}
                  </p>
                </div>
              )}
              {pushError && (
                <div className="flex items-start gap-3 rounded-xl px-4 py-3"
                  style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                  <AlertCircle size={15} style={{ color: 'var(--accent-sky)' }} className="shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium" style={{ color: 'var(--accent-sky)' }}>Push failed</p>
                    <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--muted-foreground)' }}>{pushError}</p>
                  </div>
                  <button onClick={connect} className="text-xs font-semibold shrink-0 px-2.5 py-1 rounded-lg"
                    style={{ background: 'var(--muted)', color: 'var(--accent-sky)', border: '1px solid var(--border)' }}>
                    Reconnect
                  </button>
                </div>
              )}

              {loading && (
                <div className="flex flex-col gap-2">
                  {[...Array(4)].map((_, i) => <div key={i} className="h-14 rounded-xl skeleton" />)}
                </div>
              )}
              {error && !loading && (
                <div className="flex flex-col items-center gap-3 py-8 text-center">
                  <AlertCircle size={24} style={{ color: 'var(--accent-sky)' }} />
                  <p className="text-sm" style={{ color: 'var(--muted-foreground)' }}>{error}</p>
                  <button onClick={retry} className="text-sm font-semibold" style={{ color: 'var(--accent-sky)' }}>Retry</button>
                </div>
              )}

              {ctx && !loading && entries.length > 0 && (
                <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)' }}>
                  <div className="flex items-center gap-2 px-4 py-2.5" style={{ background: 'var(--muted)', borderBottom: '1px solid var(--border)' }}>
                    <Clock size={12} style={{ color: 'var(--muted-foreground)' }} />
                    <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--muted-foreground)' }}>
                      {entries.length} events ready
                    </span>
                  </div>
                  <div style={{ maxHeight: '360px', overflowY: 'auto' }}>
                    {entries.map((entry) => (
                      <EntryRow key={entry.id} entry={entry} onToggle={toggleEntry} pushed={pushedIds.has(entry.id)} />
                    ))}
                  </div>
                </div>
              )}

              {!token && !loading && (
                <p className="text-xs text-center py-4" style={{ color: 'var(--muted-foreground)' }}>
                  Connect your Google account above to enable calendar push.
                </p>
              )}
            </div>
          </div>

          {/* Google app connections */}
          <div className="rounded-lg overflow-hidden" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
            <div className="flex items-center gap-3 px-5 py-3.5" style={{ borderBottom: '1px solid var(--border)', background: 'var(--muted)' }}>
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                <Zap size={13} style={{ color: 'var(--accent-sky)' }} />
              </div>
              <p className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>Google App Connections</p>
            </div>
            <div className="p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {GOOGLE_APPS.map((app) => {
                  // A live-but-not-yet-connected Google app is an actionable card:
                  // clicking it launches the OAuth connect flow.
                  const connectable = app.live && !token
                  return (
                  <button
                    key={app.name}
                    type="button"
                    disabled={!connectable}
                    onClick={connectable ? () => connect() : undefined}
                    className="text-left rounded-xl p-3.5 transition-all enabled:hover:-translate-y-0.5 disabled:cursor-default"
                    style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                          style={{ background: `${app.color}18` }}>
                          <app.icon size={13} style={{ color: app.color }} />
                        </div>
                        <p className="text-xs font-semibold" style={{ color: 'var(--foreground)' }}>{app.name}</p>
                      </div>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0"
                        style={app.live && token
                          ? { background: 'var(--muted)', color: 'var(--accent-sky)', border: '1px solid var(--border)' }
                          : app.live
                          ? { background: 'var(--muted)', color: 'var(--accent-sky)', border: '1px solid var(--border)' }
                          : { background: 'var(--card)', color: 'var(--muted-foreground)', border: '1px solid var(--border)' }}>
                        {app.live ? (token ? 'Active' : 'Connect') : 'Soon'}
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed" style={{ color: 'var(--muted-foreground)' }}>{app.desc}</p>
                  </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Agentic capabilities */}
          <div className="rounded-lg overflow-hidden" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
            <div className="flex items-center gap-3 px-5 py-3.5" style={{ borderBottom: '1px solid var(--border)', background: 'var(--muted)' }}>
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                <Zap size={13} style={{ color: 'var(--accent-sky)' }} />
              </div>
              <p className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>Agentic Capabilities</p>
            </div>
            <div className="p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {AGENTIC_FEATURES.map((item) => (
                  <div key={item.title} className="rounded-xl p-3.5"
                    style={{ background: 'var(--muted)', border: `1px solid ${item.active ? 'var(--border)' : 'var(--border)'}` }}>
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <p className="text-xs font-semibold" style={{ color: 'var(--foreground)' }}>{item.title}</p>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0"
                        style={item.active
                          ? { background: 'var(--muted)', color: 'var(--accent-sky)', border: '1px solid var(--border)' }
                          : { background: 'var(--card)', color: 'var(--muted-foreground)', border: '1px solid var(--border)' }}>
                        {item.active ? 'Active' : 'Roadmap'}
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed" style={{ color: 'var(--muted-foreground)' }}>{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>
      </div>
    </AppShell>
  )
}
