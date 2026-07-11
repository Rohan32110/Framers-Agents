'use client'
export const dynamic = 'force-dynamic'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createFrameditClient } from '@/lib/framedit-client'
import { AppShell } from '@/components/framer-agent/app-shell'
import { useStudentData } from '@/hooks/use-student-data'
import { daysUntilDate } from '@/lib/utils'
import Image from 'next/image'
import {
  LogOut, User, Bell, CheckCircle,
  Clock, Plus, Trash2, AlertTriangle, Save, Mail, BarChart2,
  Loader2, ChevronRight, Zap, Sun, Moon
} from 'lucide-react'
import { useTheme } from '@/lib/use-theme'

interface ExamOverride { courseCode: string; date: string }

interface StudySettingsState {
  studyHoursPerDay: number
  preferredStartTime: string
  morningBriefingTime: string
  morningEmailEnabled: boolean
  morningEmailAddress: string
  examDateOverrides: ExamOverride[]
  calendarAutoPushEnabled: boolean
}

// ── Primitives ────────────────────────────────────────────────────────────────

function Toggle({ on, onToggle, disabled }: { on: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onToggle} disabled={disabled}
      className="relative w-11 h-6 rounded-full transition-all duration-300 shrink-0 disabled:opacity-40"
      style={{ background: on ? 'linear-gradient(135deg,#7C5CFC,#4F8EF7)' : 'rgba(255,255,255,0.1)', boxShadow: on ? '0 0 14px rgba(124,92,252,0.4)' : 'none' }}
      role="switch" aria-checked={on}>
      <span className="absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform duration-300"
        style={{ left: on ? 'calc(100% - 1.25rem)' : '0.25rem' }} />
    </button>
  )
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-bold uppercase tracking-[0.12em] mb-1.5" style={{ color: 'var(--text-muted)' }}>
      {children}
    </p>
  )
}

function FieldInput({ label, hint, ...props }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <Label>{label}</Label>
      <input {...props}
        className="w-full rounded-xl px-3 py-2.5 text-sm focus:outline-none transition-all"
        style={{ background: 'var(--bg-input)', border: '1px solid var(--border-mid)', color: 'var(--text-primary)' }} />
      {hint && <p className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>{hint}</p>}
    </div>
  )
}


// ── Feasibility ───────────────────────────────────────────────────────────────

function FeasibilityAlert({ ctx, hoursPerDay, examOverrides }: {
  ctx: ReturnType<typeof useStudentData>['ctx']
  hoursPerDay: number
  examOverrides: ExamOverride[]
}) {
  if (!ctx || ctx.courses.length === 0) return null

  const alerts: { course: string; daysLeft: number; hoursNeeded: number; possible: boolean }[] = []
  ctx.courses.forEach((course) => {
    const incomplete = (course.topics ?? []).filter((t) => !t.completed).length
    if (incomplete === 0) return
    let examDate: Date | null = null
    const override = examOverrides.find((o) => o.courseCode === course.code)
    if (override?.date) { examDate = new Date(override.date) }
    else {
      const event = ctx.upcomingEvents?.find(
        (e) => (e.eventType === 'exam' || e.eventType === 'ct') && e.description.toLowerCase().includes(course.code.toLowerCase())
      )
      if (event?.date) examDate = new Date(event.date)
    }
    if (!examDate) return
    const daysLeft = daysUntilDate(examDate)
    if (daysLeft <= 0) return
    alerts.push({ course: course.code, daysLeft, hoursNeeded: incomplete * 0.5, possible: daysLeft * hoursPerDay >= incomplete * 0.5 })
  })

  if (alerts.length === 0) return null
  return (
    <div className="flex flex-col gap-1.5 mt-4">
      <Label>Feasibility check</Label>
      {alerts.map((a) => (
        <div key={a.course} className="flex items-center gap-3 rounded-xl px-3 py-2.5"
          style={a.possible
            ? { background: 'rgba(52,211,153,0.07)', border: '1px solid rgba(52,211,153,0.18)' }
            : { background: 'rgba(248,113,113,0.07)', border: '1px solid rgba(248,113,113,0.18)' }}>
          {a.possible
            ? <CheckCircle size={13} style={{ color: '#34D399' }} className="shrink-0" />
            : <AlertTriangle size={13} style={{ color: '#F87171' }} className="shrink-0" />}
          <div className="flex-1 min-w-0">
            <span className="text-xs font-semibold" style={{ color: a.possible ? '#6EE7B7' : '#FCA5A5' }}>{a.course}</span>
            <span className="text-xs ml-1.5" style={{ color: 'var(--text-muted)' }}>
              {a.possible
                ? `${a.daysLeft}d left · ${a.hoursNeeded.toFixed(1)}h needed · feasible`
                : `Need ${a.hoursNeeded.toFixed(1)}h but only ${(a.daysLeft * hoursPerDay).toFixed(1)}h available`}
            </span>
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function SettingsPage() {
  const { ctx, accessToken } = useStudentData()
  const router = useRouter()
  const { dark, toggle } = useTheme()
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [googleConnected, setGoogleConnected] = useState(false)
  const [newOverride, setNewOverride] = useState<ExamOverride>({ courseCode: '', date: '' })
const [settings, setSettings] = useState<StudySettingsState>({
    studyHoursPerDay: 1.0,
    preferredStartTime: '09:00',
    morningBriefingTime: '09:00',
    morningEmailEnabled: false,
    morningEmailAddress: '',
    examDateOverrides: [],
    calendarAutoPushEnabled: false,
  })

  const loadSettings = useCallback(async () => {
    if (!accessToken) return
    try {
      const res = await fetch('/api/study-settings', { headers: { Authorization: `Bearer ${accessToken}` } })
      if (res.ok) {
        const data = await res.json()
        setSettings({
          studyHoursPerDay: data.studyHoursPerDay ?? 1.0,
          preferredStartTime: data.preferredStartTime ?? '09:00',
          morningBriefingTime: data.morningBriefingTime ?? '09:00',
          morningEmailEnabled: data.morningEmailEnabled ?? false,
          morningEmailAddress: data.morningEmailAddress ?? '',
          examDateOverrides: data.examDateOverrides ?? [],
          calendarAutoPushEnabled: data.calendarAutoPushEnabled ?? false,
        })
        setGoogleConnected(!!data.googleConnected)
      }
    } catch { /* use defaults */ }
  }, [accessToken])

  useEffect(() => { loadSettings() }, [loadSettings])

  async function saveSettings() {
    if (!accessToken) return
    setSaving(true)
    try {
      await fetch('/api/study-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify(settings),
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch { /* ignore */ } finally { setSaving(false) }
  }

  async function handleSignOut() {
    setSigningOut(true)
    try {
      const supabase = createFrameditClient()
      await supabase.auth.signOut()
      router.replace('/login')
    } catch { setSigningOut(false) }
  }

  function addExamOverride() {
    if (!newOverride.courseCode || !newOverride.date) return
    setSettings((s) => ({ ...s, examDateOverrides: [...s.examDateOverrides, { ...newOverride }] }))
    setNewOverride({ courseCode: '', date: '' })
  }

  const hrs = Math.max(settings.studyHoursPerDay, 0.5)
  const briefingTimeLabel = (() => {
    const [h, m] = (settings.morningBriefingTime ?? '09:00').split(':').map(Number)
    const hour = Number.isFinite(h) ? h : 9
    const min = Number.isFinite(m) ? m : 0
    const period = hour >= 12 ? 'PM' : 'AM'
    const h12 = hour % 12 === 0 ? 12 : hour % 12
    return `${h12}:${String(min).padStart(2, '0')} ${period}`
  })()

  return (
    <AppShell>
      <div className="min-h-full flex flex-col">

        {/* ── Page header ───────────────────────────────────────────────── */}
        <div className="page-hero relative overflow-hidden px-5 py-7 md:px-8 md:py-9 shrink-0"
          style={{ background: 'linear-gradient(135deg, #0F1020 0%, #12102A 60%, #0F1120 100%)', borderBottom: '1px solid var(--border-subtle)' }}>
          {/* ambient glows */}
          <div className="pointer-events-none absolute -top-12 -right-8 w-56 h-56 rounded-full opacity-25"
            style={{ background: 'radial-gradient(circle, rgba(124,92,252,0.5) 0%, transparent 70%)', filter: 'blur(40px)' }} />
          <div className="pointer-events-none absolute bottom-0 left-1/4 w-40 h-40 rounded-full opacity-10"
            style={{ background: 'radial-gradient(circle, rgba(79,142,247,0.6) 0%, transparent 70%)', filter: 'blur(30px)' }} />
          <div className="pointer-events-none absolute inset-0 opacity-[0.025]"
            style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(90deg,rgba(255,255,255,0.5) 1px,transparent 1px)', backgroundSize: '28px 28px' }} />

          <div className="relative flex items-center gap-5 max-w-3xl">
            <div className="flex-1">
              <p className="hero-eyebrow text-[10px] font-bold uppercase tracking-[0.14em] mb-2" style={{ color: '#A78BFA' }}>Preferences</p>
              <h1 className="text-2xl md:text-3xl font-bold text-white mb-1.5 leading-tight" style={{ fontFamily: 'var(--font-display)' }}>
                Settings
              </h1>
              <p className="text-sm max-w-md leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Configure your study schedule, daily briefing time, exam dates, and integrations.
              </p>

              {/* Quick-stats row */}
              <div className="flex flex-wrap items-center gap-2 mt-4">
                {[
                  { label: 'Study / day', value: `${hrs}h`, color: '#A78BFA' },
                  { label: 'Google', value: googleConnected ? 'Connected' : 'Off', color: googleConnected ? '#34D399' : '#F87171' },
                  { label: 'Email', value: settings.morningEmailEnabled ? 'On' : 'Off', color: settings.morningEmailEnabled ? '#22D3EE' : '#64748B' },
                  { label: 'Overrides', value: String(settings.examDateOverrides.length), color: '#FBBF24' },
                ].map((s) => (
                  <div key={s.label} className="flex items-center gap-1.5 rounded-full px-2.5 py-1"
                    style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.09)' }}>
                    <span className="text-xs font-bold" style={{ color: s.color }}>{s.value}</span>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{s.label}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="hidden md:block shrink-0 relative">
              <div className="absolute inset-0 rounded-full opacity-30 animate-pulse-slow"
                style={{ background: 'radial-gradient(circle, rgba(124,92,252,0.5) 0%, transparent 70%)', filter: 'blur(16px)' }} />
              <div className="relative w-20 h-20">
                <Image src="/frameragent.png" alt="Framer" fill className="object-contain animate-float"
                  style={{ filter: 'drop-shadow(0 0 14px rgba(124,92,252,0.45))' }} />
              </div>
            </div>
          </div>
        </div>

        {/* ── Body ─────────────────────────────────────────────────────── */}
        <div className="flex-1 px-5 py-6 md:px-8 md:py-8 pb-28 md:pb-10 w-full">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">

            {/* ── LEFT COLUMN ─────────────────────────────────────────── */}
            <div className="flex flex-col gap-6">

              {/* Card 1: Account */}
              <div className="rounded-xl overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(124,92,252,0.15)', border: '1px solid rgba(124,92,252,0.25)' }}>
                      <User size={13} style={{ color: '#A78BFA' }} />
                    </div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Account</p>
                  </div>
                  <button onClick={handleSignOut} disabled={signingOut}
                    className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg transition-all hover:opacity-80"
                    style={{ background: 'rgba(248,113,113,0.1)', color: '#F87171', border: '1px solid rgba(248,113,113,0.2)' }}>
                    <LogOut size={11} /> {signingOut ? 'Signing out…' : 'Sign out'}
                  </button>
                </div>
                <div className="px-6 py-5">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 text-lg font-bold"
                      style={{ background: 'linear-gradient(135deg,#7C5CFC,#4F8EF7)', color: '#fff' }}>
                      {(ctx?.student?.fullName ?? ctx?.student?.name ?? 'U')[0].toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-base font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {ctx?.student?.fullName ?? ctx?.student?.name ?? '—'}
                      </p>
                      <p className="text-xs truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>{ctx?.student?.email ?? '—'}</p>
                    </div>
                  </div>
                  {ctx?.student && (
                    <div className="flex flex-wrap gap-2 mt-4 pt-4" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                      {[
                        ctx.student.department,
                        ctx.student.semester != null && `Semester ${ctx.student.semester}`,
                        ctx.student.section,
                        ctx.student.cgpa && `CGPA ${ctx.student.cgpa}`,
                      ].filter(Boolean).map((tag) => (
                        <span key={String(tag)} className="text-xs font-medium px-3 py-1 rounded-full"
                          style={{ background: 'rgba(124,92,252,0.1)', border: '1px solid rgba(124,92,252,0.18)', color: '#A78BFA' }}>
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Card 2: Study Schedule */}
              <div className="rounded-xl overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                <div className="flex items-center gap-3 px-6 py-4" style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(79,142,247,0.15)', border: '1px solid rgba(79,142,247,0.25)' }}>
                    <Clock size={13} style={{ color: '#93C5FD' }} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Study Schedule</p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Daily hours and preferred start time</p>
                  </div>
                </div>
                <div className="px-6 py-5 flex flex-col gap-5">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Study hours per day</p>
                      <span className="text-sm font-bold px-3 py-0.5 rounded-full"
                        style={{ background: 'rgba(79,142,247,0.15)', color: '#93C5FD', border: '1px solid rgba(79,142,247,0.25)' }}>
                        {hrs}h / day
                      </span>
                    </div>
                    <input type="range" min={0.5} max={12} step={0.5} value={hrs}
                      onChange={(e) => setSettings((s) => ({ ...s, studyHoursPerDay: parseFloat(e.target.value) }))}
                      className="w-full" style={{ accentColor: '#4F8EF7' }} />
                    <div className="flex justify-between text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
                      <span>30 min</span><span>6 h</span><span>12 h</span>
                    </div>
                  </div>
                  <div style={{ borderTop: '1px solid var(--border-subtle)' }} />
                  <FieldInput label="Preferred study start time" type="time"
                    value={settings.preferredStartTime}
                    onChange={(e) => setSettings((s) => ({ ...s, preferredStartTime: e.target.value }))}
                    hint="Study blocks on your calendar and daily plan start from this time" />
                  <FeasibilityAlert ctx={ctx} hoursPerDay={hrs} examOverrides={settings.examDateOverrides} />
                </div>
              </div>

              {/* Card 3: Exam Date Overrides */}
              <div className="rounded-xl overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                <div className="flex items-center gap-3 px-6 py-4" style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(251,191,36,0.15)', border: '1px solid rgba(251,191,36,0.25)' }}>
                    <BarChart2 size={13} style={{ color: '#FBBF24' }} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Exam Date Overrides</p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Manually pin exam dates per course</p>
                  </div>
                </div>
                <div className="px-6 py-5 flex flex-col gap-4">
                  {settings.examDateOverrides.length > 0 ? (
                    <ul className="flex flex-col gap-2">
                      {settings.examDateOverrides.map((o, i) => (
                        <li key={i} className="flex items-center gap-3 rounded-lg px-4 py-3"
                          style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                          <span className="text-xs font-bold px-2.5 py-1 rounded-md"
                            style={{ background: 'rgba(251,191,36,0.12)', color: '#FBBF24', border: '1px solid rgba(251,191,36,0.2)' }}>
                            {o.courseCode}
                          </span>
                          <span className="flex-1 text-sm" style={{ color: 'var(--text-primary)' }}>
                            {new Date(o.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                          <button onClick={() => setSettings((s) => ({ ...s, examDateOverrides: s.examDateOverrides.filter((_, idx) => idx !== i) }))}
                            className="p-1.5 rounded-lg transition-all hover:opacity-80"
                            style={{ color: 'var(--text-muted)', background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.15)' }}>
                            <Trash2 size={12} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm py-1" style={{ color: 'var(--text-muted)' }}>No overrides set — add one below.</p>
                  )}

                  <div style={{ borderTop: '1px solid var(--border-subtle)' }} />

                  <div className="grid grid-cols-2 gap-3">
                    <FieldInput label="Course code" type="text"
                      placeholder={ctx?.courses?.[0]?.code ?? 'e.g. CSE301'}
                      value={newOverride.courseCode}
                      onChange={(e) => setNewOverride((n) => ({ ...n, courseCode: e.target.value.toUpperCase() }))} />
                    <FieldInput label="Exam date" type="date" value={newOverride.date}
                      onChange={(e) => setNewOverride((n) => ({ ...n, date: e.target.value }))} />
                  </div>
                  <button onClick={addExamOverride} disabled={!newOverride.courseCode || !newOverride.date}
                    className="flex items-center justify-center gap-2 w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-all hover:opacity-90 disabled:opacity-40"
                    style={{ background: 'linear-gradient(135deg,#FBBF24,#F97316)', color: '#0F172A' }}>
                    <Plus size={14} /> Add Override
                  </button>

                  {ctx?.courses && ctx.courses.length > 0 && (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>Quick-fill</p>
                      <div className="flex flex-wrap gap-1.5">
                        {ctx.courses.map((c) => (
                          <button key={c.code} onClick={() => setNewOverride((n) => ({ ...n, courseCode: c.code }))}
                            className="text-xs font-semibold px-3 py-1 rounded-full transition-all hover:opacity-80"
                            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-mid)', color: 'var(--text-secondary)' }}>
                            {c.code}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* ── RIGHT COLUMN ────────────────────────────────────────── */}
            <div className="flex flex-col gap-6">

              {/* Card 4: Integrations & automation moved to dedicated pages */}
              <div className="rounded-xl overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                <div className="flex items-center gap-3 px-6 py-4" style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(34,211,238,0.15)', border: '1px solid rgba(34,211,238,0.25)' }}>
                    <Zap size={13} style={{ color: '#22D3EE' }} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Integrations & automation</p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Email briefings + Google Calendar live together now</p>
                  </div>
                </div>
                <div className="px-6 py-5 flex flex-col gap-3">
                  <div className="flex items-center gap-3 rounded-xl px-4 py-3"
                    style={{ background: googleConnected ? 'rgba(52,211,153,0.07)' : 'var(--bg-elevated)', border: `1px solid ${googleConnected ? 'rgba(52,211,153,0.2)' : 'var(--border-subtle)'}` }}>
                    <CheckCircle size={15} style={{ color: googleConnected ? '#34D399' : 'var(--text-muted)' }} className="shrink-0" />
                    <p className="text-xs flex-1" style={{ color: googleConnected ? '#6EE7B7' : 'var(--text-muted)' }}>
                      {googleConnected ? 'Google connected' : 'Google not connected yet'}
                    </p>
                  </div>
                  <a href="/framer-agent/calendar"
                    className="flex items-center gap-3 w-full rounded-xl px-4 py-3 text-sm font-medium transition-all hover:opacity-90"
                    style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-mid)', color: 'var(--text-primary)' }}>
                    <Mail size={15} style={{ color: '#22D3EE' }} className="shrink-0" />
                    <span className="flex-1 font-semibold">Email & Calendar integrations</span>
                    <ChevronRight size={14} style={{ color: 'var(--text-muted)' }} />
                  </a>
                  <a href="/framer-agent/workflows"
                    className="flex items-center gap-3 w-full rounded-xl px-4 py-3 text-sm font-medium transition-all hover:opacity-90"
                    style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-mid)', color: 'var(--text-primary)' }}>
                    <Zap size={15} style={{ color: 'var(--accent-violet)' }} className="shrink-0" />
                    <span className="flex-1 font-semibold">Workflow automation builder</span>
                    <ChevronRight size={14} style={{ color: 'var(--text-muted)' }} />
                  </a>
                </div>
              </div>

              {/* Card: Appearance & agent status (moved here from the sidebar). */}
              <div className="rounded-xl px-6 py-5"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                <p className="text-sm font-semibold mb-4" style={{ color: 'var(--text-primary)' }}>Appearance & status</p>

                {/* Dark mode toggle */}
                <button onClick={toggle}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl mb-4 transition-all hover:opacity-90"
                  style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                  <span className="flex items-center gap-2.5">
                    {dark ? <Sun size={15} style={{ color: '#FBBF24' }} /> : <Moon size={15} style={{ color: '#A78BFA' }} />}
                    <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>{dark ? 'Light mode' : 'Dark mode'}</span>
                  </span>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{dark ? 'On' : 'Off'}</span>
                </button>

                {/* Agent status — reflects what's actually enabled. */}
                <div className="rounded-xl p-3.5" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                  <div className="flex items-center gap-2 mb-2.5">
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: '#10B981', animation: 'pulse-slow 2s ease-in-out infinite' }} />
                    <p className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>Agent online</p>
                  </div>
                  <div className="flex gap-1.5 flex-wrap">
                    {[
                      { label: 'Calendar', on: googleConnected && settings.calendarAutoPushEnabled },
                      { label: 'Email', on: settings.morningEmailEnabled },
                    ].map((s) => (
                      <span key={s.label}
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-md"
                        style={{
                          background: s.on ? 'rgba(52,211,153,0.1)' : 'rgba(148,163,184,0.08)',
                          border: `1px solid ${s.on ? 'rgba(52,211,153,0.22)' : 'var(--border-subtle)'}`,
                          color: s.on ? '#34D399' : 'var(--text-muted)',
                        }}>
                        {s.label} {s.on ? 'on' : 'off'}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Card 6: Push Notifications (compact info card) */}
              <div className="rounded-xl px-6 py-4 flex items-center gap-4"
                style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: 'rgba(167,139,250,0.12)', border: '1px solid rgba(167,139,250,0.2)' }}>
                  <Bell size={15} style={{ color: '#A78BFA' }} />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Push Notifications</p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>Available when Framer is installed as a PWA</p>
                </div>
                <Zap size={14} style={{ color: '#A78BFA' }} className="shrink-0 opacity-50" />
              </div>

              {/* Save button */}
              <button onClick={saveSettings} disabled={saving}
                className="flex items-center justify-center gap-2 w-full rounded-xl px-5 py-4 text-sm font-bold transition-all hover:opacity-90 disabled:opacity-60"
                style={{ background: 'linear-gradient(135deg,#7C5CFC,#4F8EF7)', color: '#fff', boxShadow: '0 4px 24px rgba(124,92,252,0.3)' }}>
                {saved
                  ? <><CheckCircle size={16} /> Saved!</>
                  : saving ? <><Loader2 size={16} className="animate-spin" /> Saving…</>
                  : <><Save size={16} /> Save settings</>}
              </button>
            </div>

          </div>
        </div>
      </div>
    </AppShell>
  )
}
