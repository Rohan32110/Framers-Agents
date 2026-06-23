'use client'

import { useState, useEffect } from 'react'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import {
  Calendar, AlertCircle, Plus, CheckCircle2, Clock,
  Zap, BookOpen, FileText, FlaskConical, ChevronRight, ExternalLink
} from 'lucide-react'
import type { UpcomingEvent, CourseProgress } from '@/lib/framedit-api'

// ── Google OAuth helpers (Google Identity Services popup code flow) ────────────

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ''
// calendar = full calendar access for the cron; openid/email to identify the user.
const SCOPES = 'https://www.googleapis.com/auth/calendar openid email'
const GIS_SRC = 'https://accounts.google.com/gsi/client'

// Minimal typings for the GIS code-client we use.
interface CodeClient {
  requestCode: () => void
}
interface CodeResponse {
  code?: string
  error?: string
}
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initCodeClient: (config: {
            client_id: string
            scope: string
            ux_mode: 'popup'
            callback: (response: CodeResponse) => void
          }) => CodeClient
        }
      }
    }
  }
}

/** Load the Google Identity Services script once, resolving when ready. */
function loadGis(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve()
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`)
    if (existing) {
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error('Failed to load Google script')))
      return
    }
    const script = document.createElement('script')
    script.src = GIS_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Failed to load Google script'))
    document.head.appendChild(script)
  })
}

function useGoogleAuth(supabaseToken: string | null) {
  const [token, setToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function connect() {
    if (!GOOGLE_CLIENT_ID) {
      alert('NEXT_PUBLIC_GOOGLE_CLIENT_ID is not configured.')
      return
    }
    if (!supabaseToken) {
      alert('Still loading your account — try again in a moment.')
      return
    }
    setLoading(true)
    try {
      await loadGis()
      const codeClient = window.google!.accounts.oauth2.initCodeClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: SCOPES,
        ux_mode: 'popup',
        callback: async (response) => {
          if (!response.code) {
            setLoading(false)
            return
          }
          try {
            const res = await fetch('/api/auth/google/exchange', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${supabaseToken}`,
              },
              body: JSON.stringify({ code: response.code }),
            })
            const data = await res.json()
            if (!res.ok || !data.access_token) {
              throw new Error(data.detail || data.error || 'Could not connect Google Calendar')
            }
            setToken(data.access_token)
            sessionStorage.setItem('google_calendar_token', data.access_token)
          } catch (err) {
            alert(err instanceof Error ? err.message : 'Google connection failed')
          } finally {
            setLoading(false)
          }
        },
      })
      codeClient.requestCode()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to start Google sign-in')
      setLoading(false)
    }
  }

  function disconnect() {
    setToken(null)
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('google_calendar_token')
    }
  }

  useEffect(() => {
    // Restore a previously obtained access token for this session.
    if (typeof window === 'undefined') return
    const saved = sessionStorage.getItem('google_calendar_token')
    if (saved) setToken(saved)
  }, [])

  return { token, loading, connect, disconnect }
}

// ── Event type meta ───────────────────────────────────────────────────────────

function eventMeta(type: UpcomingEvent['eventType']) {
  switch (type) {
    case 'exam': return { label: 'Exam', color: '#EF4444', calColor: '11', Icon: FlaskConical }
    case 'ct': return { label: 'Class Test', color: '#F97316', calColor: '6', Icon: FileText }
    case 'assignment': return { label: 'Assignment', color: '#3B82F6', calColor: '9', Icon: BookOpen }
    default: return { label: 'Holiday', color: '#10B981', calColor: '2', Icon: Calendar }
  }
}

// ── Build calendar events from student context ────────────────────────────────

interface CalEntry {
  id: string
  summary: string
  description: string
  startTime: string
  endTime: string
  colorId: string
  type: UpcomingEvent['eventType']
  selected: boolean
}

function buildCalendarEntries(
  events: UpcomingEvent[],
  courses: CourseProgress[]
): CalEntry[] {
  const entries: CalEntry[] = []

  // 1. Upcoming events (exams, CTs, assignments)
  events.forEach((e) => {
    if (e.eventType === 'holiday') return
    const meta = eventMeta(e.eventType)
    const date = new Date(e.date)
    date.setHours(e.eventType === 'exam' ? 9 : 14, 0, 0, 0)
    const endDate = new Date(date)
    endDate.setHours(endDate.getHours() + (e.eventType === 'exam' ? 2 : 1))

    entries.push({
      id: e.id,
      summary: `${meta.label}: ${e.description}`,
      description: `Auto-added by Framer Agent. Prepare well!`,
      startTime: date.toISOString(),
      endTime: endDate.toISOString(),
      colorId: meta.calColor,
      type: e.eventType,
      selected: true,
    })
  })

  // 2. Study blocks: one 1-hour block per course per week for the next 2 weeks
  const today = new Date()
  courses.forEach((course, ci) => {
    if ((course.progressPercent ?? 100) >= 80) return // skip well-covered courses
    const dayOffset = (ci % 5) + 1 // Mon–Fri spread
    for (let week = 0; week < 2; week++) {
      const d = new Date(today)
      d.setDate(d.getDate() + dayOffset + week * 7)
      d.setHours(18, 0, 0, 0) // 6 PM study block
      const end = new Date(d)
      end.setHours(19, 30, 0, 0) // 1.5 hrs

      entries.push({
        id: `study-${course.id}-w${week}`,
        summary: `Study: ${course.name}`,
        description: `Framer Agent study block. Progress: ${course.progressPercent ?? 0}%`,
        startTime: d.toISOString(),
        endTime: end.toISOString(),
        colorId: '9',
        type: 'assignment',
        selected: true,
      })
    }
  })

  return entries
}

// ── EntryRow ─────────────────────────────────────────────────────────────────

function EntryRow({
  entry, onToggle, pushed,
}: {
  entry: CalEntry
  onToggle: (id: string) => void
  pushed: boolean
}) {
  const { label, color, Icon } = eventMeta(entry.type)
  const date = new Date(entry.startTime)
  const isStudyBlock = entry.id.startsWith('study-')

  return (
    <div
      className={`flex items-center gap-3 px-4 py-3 border-b border-border last:border-0 transition-colors ${
        pushed ? 'opacity-50' : 'hover:bg-muted/40'
      }`}
    >
      <button
        onClick={() => !pushed && onToggle(entry.id)}
        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
          entry.selected
            ? 'bg-primary border-primary text-white'
            : 'border-border bg-white'
        }`}
        aria-label={entry.selected ? 'Deselect' : 'Select'}
        disabled={pushed}
      >
        {entry.selected && <CheckCircle2 size={10} fill="white" />}
      </button>

      <div
        className="w-2 h-8 rounded-full shrink-0"
        style={{ backgroundColor: isStudyBlock ? '#5B4FE8' : color }}
      />

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground truncate">{entry.summary}</p>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-xs text-muted-foreground">
            {date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
          </span>
          <span className="text-xs text-muted-foreground">
            {date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
          </span>
          <span
            className="text-[10px] font-medium px-1.5 py-0.5 rounded-full"
            style={{ backgroundColor: (isStudyBlock ? '#5B4FE8' : color) + '15', color: isStudyBlock ? '#5B4FE8' : color }}
          >
            {isStudyBlock ? 'Study block' : label}
          </span>
        </div>
      </div>

      <Icon size={14} className="shrink-0" style={{ color: isStudyBlock ? '#5B4FE8' : color }} />
    </div>
  )
}

// ── Google Apps Map (from the feature brief) ──────────────────────────────────

const GOOGLE_APPS = [
  { name: 'Google Calendar', color: '#1A73E8', tag: 'Connected', desc: 'Push study plans, exam reminders, assignment deadlines' },
  { name: 'Google Drive', color: '#4285F4', tag: 'Coming soon', desc: 'Upload syllabi, lecture notes, past papers for AI analysis' },
  { name: 'Gmail', color: '#EA4335', tag: 'Coming soon', desc: 'Morning briefings, risk alerts, weekly summaries' },
  { name: 'Google Sheets', color: '#0F9D58', tag: 'Coming soon', desc: 'Study activity log, score tracking, grade analysis' },
  { name: 'Google Docs', color: '#4285F4', tag: 'Coming soon', desc: 'Essay coach feedback, study pack output, task plans' },
]

// ── Main page ─────────────────────────────────────────────────────────────────

export default function CalendarPage() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const { ctx, loading, error, retry, accessToken } = useStudentData()
  const { token, loading: authLoading, connect, disconnect } = useGoogleAuth(accessToken)
  const [entries, setEntries] = useState<CalEntry[]>([])
  const [pushing, setPushing] = useState(false)
  const [pushResult, setPushResult] = useState<{ created: number; total: number } | null>(null)
  const [pushedIds, setPushedIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (ctx) {
      setEntries(buildCalendarEntries(ctx.upcomingEvents ?? [], ctx.courses ?? []))
    }
  }, [ctx])

  function toggleEntry(id: string) {
    setEntries((prev) => prev.map((e) => e.id === id ? { ...e, selected: !e.selected } : e))
  }

  async function pushToCalendar() {
    if (!token) return
    const selected = entries.filter((e) => e.selected && !pushedIds.has(e.id))
    if (selected.length === 0) return
    setPushing(true)
    try {
      const res = await fetch('/api/agent/calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          events: selected.map(({ summary, description, startTime, endTime, colorId }) => ({
            summary, description, startTime, endTime, colorId,
          })),
          accessToken: token,
        }),
      })
      const data = await res.json()
      setPushResult({ created: data.created, total: data.total })
      const newIds = new Set(pushedIds)
      selected.forEach((e) => newIds.add(e.id))
      setPushedIds(newIds)
    } finally {
      setPushing(false)
    }
  }

  if (!mounted) return <div className="min-h-screen bg-background" />

  const selectedCount = entries.filter((e) => e.selected && !pushedIds.has(e.id)).length

  return (
    <AppShell>
      <div className="p-5 md:p-8 flex flex-col gap-8 pb-28 md:pb-10 max-w-4xl">

        {/* Header */}
        <header className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <div className="w-8 h-8 rounded-xl bg-primary/8 flex items-center justify-center">
                <Calendar size={16} className="text-primary" />
              </div>
              <h1 className="text-xl font-bold text-foreground">Google Integrations</h1>
            </div>
            <p className="text-muted-foreground text-sm">
              Connect Framer to your Google apps for agentic scheduling and alerts.
            </p>
          </div>

          {/* Auth state */}
          {token ? (
            <div className="flex items-center gap-2 shrink-0">
              <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                <CheckCircle2 size={12} />
                Google Calendar connected
              </span>
              <button onClick={disconnect} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
                Disconnect
              </button>
            </div>
          ) : (
            <button
              onClick={connect}
              disabled={authLoading}
              className="flex items-center gap-2 bg-primary text-primary-foreground text-sm font-medium px-4 py-2 rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50 shrink-0"
            >
              <ExternalLink size={14} />
              Connect Google Calendar
            </button>
          )}
        </header>

        {/* Google Apps Map */}
        <section>
          <h2 className="text-sm font-semibold text-foreground mb-3">Google app connections</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {GOOGLE_APPS.map((app) => (
              <div key={app.name} className="bg-white border border-border rounded-2xl p-4 card-shadow">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg flex items-center justify-center" style={{ backgroundColor: app.color + '15' }}>
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: app.color }} />
                    </div>
                    <p className="text-sm font-medium text-foreground">{app.name}</p>
                  </div>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                    app.tag === 'Connected'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-muted text-muted-foreground'
                  }`}>
                    {app.tag}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{app.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Calendar push section */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-foreground">Push to Google Calendar</h2>
            <div className="flex items-center gap-2">
              {selectedCount > 0 && !pushResult && (
                <span className="text-xs text-muted-foreground">{selectedCount} selected</span>
              )}
              <button
                onClick={pushToCalendar}
                disabled={!token || pushing || selectedCount === 0}
                className="flex items-center gap-2 bg-primary text-primary-foreground text-xs font-medium px-3 py-2 rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-40"
              >
                {pushing ? (
                  <div className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Plus size={13} />
                )}
                {pushing ? 'Adding events...' : `Add ${selectedCount} to Calendar`}
              </button>
            </div>
          </div>

          {!token && (
            <div className="bg-primary/5 border border-primary/20 rounded-2xl p-5 flex items-start gap-3">
              <Zap size={16} className="text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-foreground">Connect Google Calendar to push events</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Framer will add your exam dates, class tests, assignments, and study blocks directly to your Google Calendar with reminders.
                </p>
                <button
                  onClick={connect}
                  className="mt-3 flex items-center gap-2 text-sm text-primary font-medium hover:underline"
                >
                  Connect now <ChevronRight size={13} />
                </button>
              </div>
            </div>
          )}

          {pushResult && (
            <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 mb-3">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              <p className="text-sm text-emerald-800 font-medium">
                {pushResult.created} of {pushResult.total} events added to Google Calendar
              </p>
            </div>
          )}

          {loading && (
            <div className="flex flex-col gap-2">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-14 bg-muted rounded-xl animate-pulse" />
              ))}
            </div>
          )}

          {error && !loading && (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <AlertCircle className="text-destructive w-7 h-7" />
              <p className="text-muted-foreground text-sm">{error}</p>
              <button onClick={retry} className="text-sm text-primary font-medium hover:underline">
                Retry
              </button>
            </div>
          )}

          {ctx && !loading && entries.length > 0 && (
            <div className="bg-white border border-border rounded-2xl overflow-hidden card-shadow">
              <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-muted/30">
                <Clock size={13} className="text-muted-foreground" />
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  {entries.length} events ready to push
                </span>
                <button
                  onClick={() => setEntries((p) => p.map((e) => ({ ...e, selected: true })))}
                  className="ml-auto text-xs text-primary hover:underline font-medium"
                >
                  Select all
                </button>
                <button
                  onClick={() => setEntries((p) => p.map((e) => ({ ...e, selected: false })))}
                  className="text-xs text-muted-foreground hover:text-foreground hover:underline"
                >
                  None
                </button>
              </div>
              {entries.map((entry) => (
                <EntryRow
                  key={entry.id}
                  entry={entry}
                  onToggle={toggleEntry}
                  pushed={pushedIds.has(entry.id)}
                />
              ))}
            </div>
          )}
        </section>

        {/* Agentic features coming soon */}
        <section>
          <h2 className="text-sm font-semibold text-foreground mb-3">Agentic capabilities</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { title: 'Deadline Brain', desc: 'Reads syllabi PDFs, extracts deadlines, populates calendar automatically', status: 'Roadmap' },
              { title: 'Smart Study Scheduler', desc: 'Checks free windows in your calendar, builds a realistic weekly plan', status: 'Roadmap' },
              { title: 'Risk Detector', desc: 'Notices subjects untouched for 5 days with exam in 3 — alerts you proactively', status: 'Active' },
              { title: 'Morning Briefing', desc: 'Every morning: what is due today, what to study, what is coming this week', status: 'Active' },
              { title: 'Assignment Breakdown', desc: 'Breaks big tasks into daily mini-deadlines with a subtask timeline in Google Docs', status: 'Roadmap' },
              { title: 'Performance-Aware Rebalancing', desc: 'Low midterm score? Shifts more study time to that subject automatically', status: 'Roadmap' },
            ].map((item) => (
              <div key={item.title} className="bg-white border border-border rounded-2xl p-4 card-shadow">
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <p className="text-sm font-semibold text-foreground">{item.title}</p>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                    item.status === 'Active'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-muted text-muted-foreground'
                  }`}>
                    {item.status}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

      </div>
    </AppShell>
  )
}
