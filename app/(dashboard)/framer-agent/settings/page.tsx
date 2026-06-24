'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createFrameditClient } from '@/lib/framedit-client'
import { AppShell } from '@/components/framer-agent/app-shell'
import { useStudentData } from '@/hooks/use-student-data'
import { daysUntilDate } from '@/lib/utils'
import Image from 'next/image'
import {
  LogOut, User, Bell, Calendar, BookOpen, ExternalLink, CheckCircle,
  Clock, Plus, Trash2, AlertTriangle, Save, Mail, BarChart2,
  Send, Loader2, ChevronRight, Zap
} from 'lucide-react'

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


function StatusChip({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
      style={ok
        ? { background: 'rgba(52,211,153,0.12)', color: '#34D399', border: '1px solid rgba(52,211,153,0.2)' }
        : { background: 'rgba(255,255,255,0.06)', color: 'var(--text-muted)', border: '1px solid var(--border-subtle)' }}>
      {label}
    </span>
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
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [sendingEmail, setSendingEmail] = useState(false)
  const [emailResult, setEmailResult] = useState<{ ok?: boolean; error?: string } | null>(null)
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

  async function sendEmailNow() {
    if (!accessToken) return
    setSendingEmail(true)
    setEmailResult(null)
    try {
      const res = await fetch('/api/agent/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ to: settings.morningEmailAddress || undefined }),
      })
      const data = await res.json()
      if (res.ok) { setEmailResult({ ok: true }); setTimeout(() => setEmailResult(null), 5000) }
      else { setEmailResult({ error: data.detail ?? data.error ?? 'Failed to send' }) }
    } catch { setEmailResult({ error: 'Network error' }) }
    finally { setSendingEmail(false) }
  }

  function addExamOverride() {
    if (!newOverride.courseCode || !newOverride.date) return
    setSettings((s) => ({ ...s, examDateOverrides: [...s.examDateOverrides, { ...newOverride }] }))
    setNewOverride({ courseCode: '', date: '' })
  }

  const hrs = Math.max(settings.studyHoursPerDay, 0.5)
  const briefingTimeLabel = settings.morningBriefingTime
    ? new Date(`2000-01-01T${settings.morningBriefingTime}`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    : '—'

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
                  { label: 'Email', value: settings.morningEmailEnabled ? briefingTimeLabel : 'Off', color: settings.morningEmailEnabled ? '#22D3EE' : '#64748B' },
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

              {/* Card 4: Morning Briefing */}
              <div className="rounded-xl overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                <div className="flex items-center gap-3 px-6 py-4" style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(34,211,238,0.15)', border: '1px solid rgba(34,211,238,0.25)' }}>
                    <Mail size={13} style={{ color: '#22D3EE' }} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Morning Briefing</p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Daily personalised study plan via email</p>
                  </div>
                </div>
                <div className="px-6 py-5 flex flex-col gap-5">
                  <label className="flex items-center justify-between cursor-pointer gap-4">
                    <div>
                      <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>Enable daily email briefing</p>
                      <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>Today&apos;s plan · urgent exams · progress summary</p>
                    </div>
                    <Toggle on={settings.morningEmailEnabled}
                      onToggle={() => setSettings((s) => ({ ...s, morningEmailEnabled: !s.morningEmailEnabled }))} />
                  </label>

                  {settings.morningEmailEnabled && (
                    <>
                      <div style={{ borderTop: '1px solid var(--border-subtle)' }} />
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-muted)' }}>Send at (Dhaka)</p>
                          <div className="relative">
                            <Clock size={13} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: '#22D3EE' }} />
                            <input type="time" value={settings.morningBriefingTime}
                              onChange={(e) => setSettings((s) => ({ ...s, morningBriefingTime: e.target.value }))}
                              className="w-full rounded-xl pl-9 pr-3 py-2.5 text-sm focus:outline-none"
                              style={{ background: 'var(--bg-input)', border: '1px solid rgba(34,211,238,0.3)', color: 'var(--text-primary)' }} />
                          </div>
                          <p className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>±15 min window</p>
                        </div>
                        <FieldInput label="Send briefing to" type="email"
                          placeholder={ctx?.student?.email ?? 'your@email.com'}
                          value={settings.morningEmailAddress}
                          onChange={(e) => setSettings((s) => ({ ...s, morningEmailAddress: e.target.value }))} />
                      </div>

                      {settings.morningEmailAddress && (
                        <div className="flex items-start gap-2.5 rounded-xl px-4 py-3"
                          style={{ background: 'rgba(34,211,238,0.06)', border: '1px solid rgba(34,211,238,0.14)' }}>
                          <Bell size={13} style={{ color: '#22D3EE' }} className="shrink-0 mt-0.5" />
                          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                            Sending to <span style={{ color: '#22D3EE', fontWeight: 600 }}>{settings.morningEmailAddress}</span> at{' '}
                            <span style={{ color: '#22D3EE', fontWeight: 600 }}>{briefingTimeLabel}</span> Dhaka time.
                          </p>
                        </div>
                      )}

                      <button onClick={sendEmailNow} disabled={sendingEmail}
                        className="flex items-center justify-center gap-2 w-full rounded-xl px-4 py-2.5 text-sm font-semibold transition-all hover:opacity-90 disabled:opacity-60"
                        style={{ background: 'rgba(34,211,238,0.1)', border: '1px solid rgba(34,211,238,0.22)', color: '#22D3EE' }}>
                        {sendingEmail ? <><Loader2 size={14} className="animate-spin" /> Sending…</> : <><Send size={14} /> Send today&apos;s briefing now</>}
                      </button>
                      {emailResult?.ok && (
                        <div className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs"
                          style={{ background: 'rgba(52,211,153,0.08)', border: '1px solid rgba(52,211,153,0.2)', color: '#6EE7B7' }}>
                          <CheckCircle size={13} /> Email sent — check your inbox.
                        </div>
                      )}
                      {emailResult?.error && (
                        <div className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs"
                          style={{ background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.2)', color: '#FCA5A5' }}>
                          <AlertTriangle size={13} /> {emailResult.error}
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Card 5: Google Integrations */}
              <div className="rounded-xl overflow-hidden" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
                <div className="flex items-center gap-3 px-6 py-4" style={{ borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-elevated)' }}>
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'rgba(52,211,153,0.15)', border: '1px solid rgba(52,211,153,0.25)' }}>
                    <Calendar size={13} style={{ color: '#34D399' }} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>Google Integrations</p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Connect to push events and receive briefings</p>
                  </div>
                </div>
                <div className="px-6 py-5 flex flex-col gap-5">
                  {/* Connection */}
                  {googleConnected ? (
                    <div className="flex items-center gap-3 rounded-xl px-4 py-3.5"
                      style={{ background: 'rgba(52,211,153,0.07)', border: '1px solid rgba(52,211,153,0.2)' }}>
                      <CheckCircle size={16} style={{ color: '#34D399' }} />
                      <div className="flex-1">
                        <p className="text-sm font-semibold" style={{ color: '#6EE7B7' }}>Google account connected</p>
                        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>Calendar push and briefings are active</p>
                      </div>
                      <a href="/framer-agent/calendar" className="flex items-center gap-1 text-xs font-semibold shrink-0 px-2.5 py-1.5 rounded-lg"
                        style={{ color: '#34D399', background: 'rgba(52,211,153,0.1)', border: '1px solid rgba(52,211,153,0.2)' }}>
                        Manage <ChevronRight size={12} />
                      </a>
                    </div>
                  ) : (
                    <a href="/api/auth/google"
                      className="flex items-center gap-3 w-full rounded-xl px-4 py-3.5 text-sm font-medium transition-all hover:opacity-90"
                      style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-mid)', color: 'var(--text-primary)' }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                      </svg>
                      <span className="flex-1 font-semibold">Connect Google Account</span>
                      <ExternalLink size={13} style={{ color: 'var(--text-muted)' }} />
                    </a>
                  )}

                  <div style={{ borderTop: '1px solid var(--border-subtle)' }} />

                  {/* Auto-push toggle */}
                  <label className="flex items-center justify-between cursor-pointer gap-4">
                    <div>
                      <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>Auto-push study plan at 6:00 AM</p>
                      <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>Pushes today&apos;s blocks to Google Calendar daily</p>
                    </div>
                    <Toggle on={settings.calendarAutoPushEnabled} disabled={!googleConnected}
                      onToggle={() => setSettings((s) => ({ ...s, calendarAutoPushEnabled: !s.calendarAutoPushEnabled }))} />
                  </label>

                  <div style={{ borderTop: '1px solid var(--border-subtle)' }} />

                  {/* Services grid */}
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider mb-3" style={{ color: 'var(--text-muted)' }}>Connected services</p>
                    <div className="grid grid-cols-2 gap-2.5">
                      {[
                        { name: 'Calendar', desc: 'Study blocks & exams', icon: Calendar, live: true },
                        { name: 'Email', desc: 'Morning briefings', icon: Mail, live: true },
                        { name: 'Drive', desc: 'Syllabus & notes', icon: BookOpen, live: false },
                        { name: 'Sheets', desc: 'Progress log', icon: BarChart2, live: false },
                      ].map(({ name, desc, icon: Icon, live }) => (
                        <div key={name} className="flex items-center gap-3 rounded-xl px-3.5 py-3"
                          style={{
                            background: live && googleConnected ? 'rgba(52,211,153,0.06)' : 'var(--bg-elevated)',
                            border: live && googleConnected ? '1px solid rgba(52,211,153,0.16)' : '1px solid var(--border-subtle)',
                          }}>
                          <Icon size={14} style={{ color: live && googleConnected ? '#34D399' : 'var(--text-muted)' }} className="shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold" style={{ color: live && googleConnected ? '#6EE7B7' : 'var(--text-primary)' }}>{name}</p>
                            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>{live ? desc : 'Coming soon'}</p>
                          </div>
                          <StatusChip ok={live && googleConnected} label={live ? (googleConnected ? 'Active' : 'Off') : 'Soon'} />
                        </div>
                      ))}
                    </div>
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
