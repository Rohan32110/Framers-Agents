'use client'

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
import Image from 'next/image'

// ── Google OAuth ──────────────────────────────────────────────────────────────

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ''
const SCOPES = 'https://www.googleapis.com/auth/calendar openid email'
const GIS_SRC = 'https://accounts.google.com/gsi/client'

interface CodeClient { requestCode: () => void }
interface CodeResponse { code?: string; error?: string }
declare global {
  interface Window {
    google?: { accounts: { oauth2: { initCodeClient: (config: { client_id: string; scope: string; ux_mode: 'popup'; access_type?: 'offline'|'online'; prompt?: string; callback: (r: CodeResponse) => void }) => CodeClient } } }
  }
}

function loadGis(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve()
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`)
    if (existing) { existing.addEventListener('load', () => resolve()); existing.addEventListener('error', () => reject(new Error('GIS load failed'))); return }
    const s = document.createElement('script')
    s.src = GIS_SRC; s.async = true; s.defer = true
    s.onload = () => resolve(); s.onerror = () => reject(new Error('GIS load failed'))
    document.head.appendChild(s)
  })
}

function useGoogleAuth(supabaseToken: string | null) {
  const [token, setToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const saved = sessionStorage.getItem('google_calendar_token')
    if (saved) setToken(saved)
  }, [])

  async function connect() {
    if (!GOOGLE_CLIENT_ID) { alert('NEXT_PUBLIC_GOOGLE_CLIENT_ID is not configured.'); return }
    if (!supabaseToken) { alert('Still loading your account — try again.'); return }
    setLoading(true)
    try {
      await loadGis()
      const codeClient = window.google!.accounts.oauth2.initCodeClient({
        client_id: GOOGLE_CLIENT_ID, scope: SCOPES, ux_mode: 'popup',
        access_type: 'offline', prompt: 'consent',
        callback: async (response) => {
          if (!response.code) { setLoading(false); return }
          try {
            const res = await fetch('/api/auth/google/exchange', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${supabaseToken}` },
              body: JSON.stringify({ code: response.code }),
            })
            const data = await res.json()
            if (!res.ok || !data.access_token) throw new Error(data.detail || data.error || 'Could not connect Google Calendar')
            setToken(data.access_token)
            sessionStorage.setItem('google_calendar_token', data.access_token)
          } catch (err) { alert(err instanceof Error ? err.message : 'Google connection failed') }
          finally { setLoading(false) }
        },
      })
      codeClient.requestCode()
    } catch (err) { alert(err instanceof Error ? err.message : 'Failed to start Google sign-in'); setLoading(false) }
  }

  function disconnect() { setToken(null); sessionStorage.removeItem('google_calendar_token') }
  return { token, loading, connect, disconnect }
}

// ── Types & helpers ───────────────────────────────────────────────────────────

function eventMeta(type: UpcomingEvent['eventType']) {
  switch (type) {
    case 'exam':       return { label: 'Exam',       color: '#EF4444', calColor: '11', Icon: FlaskConical }
    case 'ct':         return { label: 'Class Test',  color: '#F97316', calColor: '6',  Icon: FileText }
    case 'assignment': return { label: 'Assignment',  color: '#3B82F6', calColor: '9',  Icon: BookOpen }
    default:           return { label: 'Holiday',     color: '#10B981', calColor: '2',  Icon: Calendar }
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
    if (e.eventType === 'holiday') return
    const meta = eventMeta(e.eventType)
    const date = new Date(e.date)
    date.setHours(e.eventType === 'exam' ? 9 : 14, 0, 0, 0)
    const endDate = new Date(date)
    endDate.setHours(endDate.getHours() + (e.eventType === 'exam' ? 2 : 1))
    entries.push({ id: e.id, summary: `${meta.label}: ${e.description}`, description: 'Auto-added by Framer Agent.', startTime: date.toISOString(), endTime: endDate.toISOString(), colorId: meta.calColor, type: e.eventType, selected: true })
  })
  const plan = buildSevenDayPlan({ courses, events, overrides, studyHoursPerDay: settings?.studyHoursPerDay ?? 1.5, preferredStartTime: settings?.preferredStartTime ?? '09:00' })
  plan.forEach((day) => day.blocks.forEach((b, bi) => {
    entries.push({ id: `study-${day.date}-${b.courseCode}-${bi}`, summary: `Study: ${b.courseName}`, description: `Framer study block (${b.startLabel}–${b.endLabel}).\n${b.reason}\n\nFocus:\n${b.subtopics.map((s) => `• ${s}`).join('\n') || 'Continue from where you left off'}`, startTime: localToISO(b.startISO), endTime: localToISO(b.endISO), colorId: '9', type: 'assignment', selected: true })
  }))
  return entries
}

// ── Event row ─────────────────────────────────────────────────────────────────

function EntryRow({ entry, onToggle, pushed }: { entry: CalEntry; onToggle: (id: string) => void; pushed: boolean }) {
  const { label, color, Icon } = eventMeta(entry.type)
  const date = new Date(entry.startTime)
  const isStudy = entry.id.startsWith('study-')
  const rowColor = isStudy ? '#7C5CFC' : color

  return (
    <div className={`flex items-center gap-3 px-4 py-3 border-b last:border-0 transition-all ${pushed ? 'opacity-40' : 'hover:bg-white/2'}`}
      style={{ borderColor: 'var(--border-subtle)' }}>
      <button onClick={() => !pushed && onToggle(entry.id)} disabled={pushed}
        className="w-4 h-4 rounded flex items-center justify-center shrink-0 transition-all"
        style={{ background: entry.selected ? rowColor : 'transparent', border: `1.5px solid ${entry.selected ? rowColor : 'var(--border-mid)'}` }}>
        {entry.selected && <CheckCircle2 size={9} color="white" />}
      </button>

      <div className="w-1.5 h-8 rounded-full shrink-0" style={{ background: rowColor }} />

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>{entry.summary}</p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
          </span>
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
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
  const [calSettings, setCalSettings] = useState<CalSettings | null>(null)

  useEffect(() => {
    if (!accessToken) return
    fetch('/api/study-settings', { headers: { Authorization: `Bearer ${accessToken}` } })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data) setCalSettings({ studyHoursPerDay: data.studyHoursPerDay ?? 1.5, preferredStartTime: data.preferredStartTime ?? '09:00', examDateOverrides: data.examDateOverrides ?? [] }) })
      .catch(() => {})
  }, [accessToken])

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

  if (!mounted) return <div className="min-h-screen" style={{ background: 'var(--bg-base)' }} />

  const selectedCount = entries.filter((e) => e.selected && !pushedIds.has(e.id)).length
  const examCount = entries.filter((e) => !e.id.startsWith('study-')).length
  const studyCount = entries.filter((e) => e.id.startsWith('study-')).length

  return (
    <AppShell>
      <div className="min-h-full flex flex-col">

        {/* ── Header ──────────────────────────────────────────────────── */}
        <div className="page-hero relative overflow-hidden px-5 py-6 md:px-8 md:py-7 shrink-0"
          style={{ background: 'linear-gradient(135deg, #071A12 0%, #0B2018 50%, #071A12 100%)', borderBottom: '1px solid rgba(52,211,153,0.15)', border: '1px solid rgba(52,211,153,0.18)' }}>
          {/* Glows */}
          <div className="pointer-events-none absolute -top-10 right-0 w-64 h-64 rounded-full opacity-25"
            style={{ background: 'radial-gradient(circle, rgba(52,211,153,0.5) 0%, transparent 70%)', filter: 'blur(40px)' }} />
          <div className="pointer-events-none absolute -bottom-8 left-1/4 w-48 h-48 rounded-full opacity-10"
            style={{ background: 'radial-gradient(circle, rgba(6,182,212,0.6) 0%, transparent 70%)', filter: 'blur(30px)' }} />
          {/* Dot grid */}
          <div className="pointer-events-none absolute inset-0"
            style={{ backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.06) 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
          {/* Shimmer */}
          <div className="pointer-events-none absolute inset-0 rounded-sm"
            style={{ background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.03) 50%, transparent 100%)', animation: 'shimmer-slide 4s ease-in-out infinite' }} />

          <div className="relative flex items-center gap-5">
            <div className="flex-1">
              <p className="hero-eyebrow text-[10px] font-bold uppercase tracking-[0.16em] mb-2" style={{ color: '#6EE7B7' }}>Integrations</p>
              <h1 className="text-2xl md:text-3xl font-bold leading-tight mb-1.5"
                style={{ color: '#FFFFFF', fontFamily: 'var(--font-display)', letterSpacing: '-0.025em', textShadow: '0 2px 12px rgba(0,0,0,0.4)' }}>
                Google Integrations
              </h1>
              <p className="text-sm max-w-lg leading-relaxed" style={{ color: 'rgba(255,255,255,0.55)' }}>
                Push your 7-day study plan and exam dates straight to Google Calendar. Connect once and Framer handles the rest.
              </p>
              <div className="flex flex-wrap gap-2 mt-4">
                {[
                  { label: 'Google', value: token ? 'Connected' : 'Disconnected', color: token ? '#34D399' : '#F87171' },
                  { label: 'Events', value: String(entries.length), color: '#67E8F9' },
                  { label: 'Exams', value: String(examCount), color: '#F87171' },
                  { label: 'Study blocks', value: String(studyCount), color: '#A78BFA' },
                ].map((s) => (
                  <div key={s.label} className="stat-pill flex flex-col items-center gap-0.5 px-3.5 py-2 rounded-xl"
                    style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.12)', backdropFilter: 'blur(8px)' }}>
                    <span className="text-base font-bold leading-none" style={{ color: s.color, fontFamily: 'var(--font-display)' }}>{s.value}</span>
                    <span className="text-[9px] font-bold uppercase tracking-[0.12em]" style={{ color: 'rgba(255,255,255,0.40)' }}>{s.label}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="hidden md:flex shrink-0 items-center justify-center self-center" style={{ marginRight: '-8px' }}>
              <div className="relative">
                <div className="absolute inset-0 rounded-full"
                  style={{ background: 'radial-gradient(circle, rgba(52,211,153,0.4) 0%, transparent 70%)', filter: 'blur(20px)', transform: 'scale(1.4)' }} />
                <Image src="/frameragent.png" alt="Framer" width={100} height={100}
                  className="relative drop-shadow-2xl"
                  style={{ filter: 'drop-shadow(0 0 20px rgba(52,211,153,0.4)) drop-shadow(0 4px 12px rgba(0,0,0,0.5))', animation: 'mascot-float 4s ease-in-out infinite' }} />
              </div>
            </div>
          </div>
        </div>

        {/* ── Body ────────────────────────────────────────────────────── */}
        <div className="flex-1 px-5 py-6 md:px-8 md:py-8 pb-28 md:pb-10 max-w-4xl w-full flex flex-col gap-6">

          {/* Google connection card */}
          <div className="rounded-lg overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
            <div className="flex items-center gap-3 px-5 py-3.5" style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(52,211,153,0.12)', border: '1px solid rgba(52,211,153,0.2)' }}>
                <Calendar size={13} style={{ color: '#34D399' }} />
              </div>
              <p className="text-sm font-semibold flex-1" style={{ color: 'var(--text-primary)' }}>Google Account</p>
              {token && (
                <button onClick={disconnect} className="text-[11px] font-semibold px-2.5 py-1 rounded-lg transition-all hover:opacity-80"
                  style={{ background: 'rgba(248,113,113,0.1)', color: '#F87171', border: '1px solid rgba(248,113,113,0.2)' }}>
                  Disconnect
                </button>
              )}
            </div>
            <div className="p-5">
              {token ? (
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  <div className="flex items-center gap-3 flex-1">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: 'rgba(52,211,153,0.1)', border: '1px solid rgba(52,211,153,0.2)' }}>
                      <CheckCircle2 size={16} style={{ color: '#34D399' }} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold" style={{ color: '#6EE7B7' }}>Connected</p>
                      <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>Framer can push events to your Google Calendar</p>
                    </div>
                  </div>
                  <button onClick={connect} disabled={authLoading}
                    className="flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl transition-all hover:opacity-80 shrink-0"
                    style={{ background: 'rgba(255,255,255,0.06)', color: 'var(--text-secondary)', border: '1px solid var(--border-mid)' }}>
                    <RefreshCw size={12} className={authLoading ? 'animate-spin' : ''} /> Re-authorize
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  <div className="flex items-start gap-3 rounded-xl px-4 py-3.5"
                    style={{ background: 'rgba(79,142,247,0.06)', border: '1px solid rgba(79,142,247,0.15)' }}>
                    <Zap size={15} style={{ color: '#4F8EF7' }} className="shrink-0 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>Connect Google Calendar to push events</p>
                      <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                        Framer will add your exam dates, class tests, and study blocks directly to your calendar with reminders.
                      </p>
                    </div>
                  </div>
                  <button onClick={connect} disabled={authLoading}
                    className="flex items-center gap-3 w-full rounded-xl px-4 py-3.5 text-sm font-medium transition-all hover:opacity-90"
                    style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-primary)' }}>
                    {authLoading
                      ? <div className="w-4 h-4 border border-white/20 border-t-white rounded-full animate-spin" />
                      : <svg width="18" height="18" viewBox="0 0 24 24" className="shrink-0">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                        </svg>}
                    <span className="flex-1">{authLoading ? 'Opening Google sign-in…' : 'Connect Google Account'}</span>
                    <ChevronRight size={14} style={{ color: 'var(--text-muted)' }} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Push to calendar */}
          <div className="rounded-lg overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
            <div className="flex flex-wrap items-center gap-3 px-5 py-3.5" style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(124,92,252,0.12)', border: '1px solid rgba(124,92,252,0.2)' }}>
                <Plus size={13} style={{ color: '#7C5CFC' }} />
              </div>
              <p className="text-sm font-semibold flex-1" style={{ color: 'var(--text-primary)' }}>Push to Google Calendar</p>
              <div className="flex items-center gap-2">
                {entries.length > 0 && (
                  <>
                    <button onClick={() => setEntries((p) => p.map((e) => ({ ...e, selected: true })))}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-lg" style={{ color: '#7C5CFC' }}>
                      All
                    </button>
                    <button onClick={() => setEntries((p) => p.map((e) => ({ ...e, selected: false })))}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-lg" style={{ color: 'var(--text-muted)' }}>
                      None
                    </button>
                  </>
                )}
                <button onClick={pushToCalendar} disabled={!token || pushing || selectedCount === 0}
                  className="flex items-center gap-2 text-xs font-bold px-3.5 py-2 rounded-xl transition-all hover:opacity-90 disabled:opacity-40"
                  style={{ background: 'linear-gradient(135deg,#7C5CFC,#4F8EF7)', color: '#fff' }}>
                  {pushing
                    ? <><div className="w-3 h-3 border border-white/30 border-t-white rounded-full animate-spin" /> Adding…</>
                    : <><Plus size={13} /> Add {selectedCount} to Calendar</>}
                </button>
              </div>
            </div>

            <div className="p-5 flex flex-col gap-3">
              {pushResult && (
                <div className="flex items-center gap-3 rounded-xl px-4 py-3"
                  style={{ background: 'rgba(52,211,153,0.07)', border: '1px solid rgba(52,211,153,0.18)' }}>
                  <CheckCircle2 size={15} style={{ color: '#34D399' }} className="shrink-0" />
                  <p className="text-sm font-medium" style={{ color: '#6EE7B7' }}>
                    {pushResult.created} of {pushResult.total} events added
                    {pushResult.failed > 0 && <span style={{ color: '#F87171' }}> · {pushResult.failed} failed</span>}
                  </p>
                </div>
              )}
              {pushError && (
                <div className="flex items-start gap-3 rounded-xl px-4 py-3"
                  style={{ background: 'rgba(248,113,113,0.07)', border: '1px solid rgba(248,113,113,0.18)' }}>
                  <AlertCircle size={15} style={{ color: '#F87171' }} className="shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium" style={{ color: '#FCA5A5' }}>Push failed</p>
                    <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--text-muted)' }}>{pushError}</p>
                  </div>
                  <button onClick={connect} className="text-xs font-semibold shrink-0 px-2.5 py-1 rounded-lg"
                    style={{ background: 'rgba(248,113,113,0.1)', color: '#F87171', border: '1px solid rgba(248,113,113,0.2)' }}>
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
                  <AlertCircle size={24} style={{ color: '#F87171' }} />
                  <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{error}</p>
                  <button onClick={retry} className="text-sm font-semibold" style={{ color: '#7C5CFC' }}>Retry</button>
                </div>
              )}

              {ctx && !loading && entries.length > 0 && (
                <div className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--border-subtle)' }}>
                  <div className="flex items-center gap-2 px-4 py-2.5" style={{ background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-subtle)' }}>
                    <Clock size={12} style={{ color: 'var(--text-muted)' }} />
                    <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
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
                <p className="text-xs text-center py-4" style={{ color: 'var(--text-muted)' }}>
                  Connect your Google account above to enable calendar push.
                </p>
              )}
            </div>
          </div>

          {/* Google app connections */}
          <div className="rounded-lg overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
            <div className="flex items-center gap-3 px-5 py-3.5" style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(79,142,247,0.12)', border: '1px solid rgba(79,142,247,0.2)' }}>
                <Zap size={13} style={{ color: '#4F8EF7' }} />
              </div>
              <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Google App Connections</p>
            </div>
            <div className="p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {GOOGLE_APPS.map((app) => (
                  <div key={app.name} className="rounded-xl p-3.5"
                    style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                          style={{ background: `${app.color}18` }}>
                          <app.icon size={13} style={{ color: app.color }} />
                        </div>
                        <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>{app.name}</p>
                      </div>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0"
                        style={app.live && token
                          ? { background: 'rgba(52,211,153,0.12)', color: '#34D399', border: '1px solid rgba(52,211,153,0.2)' }
                          : app.live
                          ? { background: 'rgba(251,191,36,0.1)', color: '#FBBF24', border: '1px solid rgba(251,191,36,0.2)' }
                          : { background: 'var(--bg-card)', color: 'var(--text-muted)', border: '1px solid var(--border-subtle)' }}>
                        {app.live ? (token ? 'Active' : 'Connect') : 'Soon'}
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>{app.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Agentic capabilities */}
          <div className="rounded-lg overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
            <div className="flex items-center gap-3 px-5 py-3.5" style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
              <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(34,211,238,0.12)', border: '1px solid rgba(34,211,238,0.2)' }}>
                <Zap size={13} style={{ color: '#22D3EE' }} />
              </div>
              <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Agentic Capabilities</p>
            </div>
            <div className="p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {AGENTIC_FEATURES.map((item) => (
                  <div key={item.title} className="rounded-xl p-3.5"
                    style={{ background: 'var(--bg-elevated)', border: `1px solid ${item.active ? 'rgba(52,211,153,0.15)' : 'var(--border-subtle)'}` }}>
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>{item.title}</p>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0"
                        style={item.active
                          ? { background: 'rgba(52,211,153,0.12)', color: '#34D399', border: '1px solid rgba(52,211,153,0.2)' }
                          : { background: 'var(--bg-card)', color: 'var(--text-muted)', border: '1px solid var(--border-subtle)' }}>
                        {item.active ? 'Active' : 'Roadmap'}
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>{item.desc}</p>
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
