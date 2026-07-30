'use client'
export const dynamic = 'force-dynamic'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createFrameditClient } from '@/lib/framedit-client'
import { AppShell } from '@/components/framer-agent/app-shell'
import { useStudentData } from '@/hooks/use-student-data'
import { daysUntilDate } from '@/lib/utils'
import { PageHero, StatPill } from '@/components/framer-agent/page-hero'
import {
  LogOut, User, Bell, CheckCircle,
  Clock, Plus, Trash2, AlertTriangle, Save, Mail, BarChart2,
  Loader2, ChevronRight, Zap, Sun, Moon
} from 'lucide-react'
import { useTheme } from '@/lib/use-theme'
import { useStudySettings } from '@/components/framer-agent/study-settings-provider'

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
      style={{ background: on ? 'linear-gradient(135deg,var(--accent-sky),var(--accent-sky))' : 'rgba(255,255,255,0.1)', boxShadow: on ? '0 0 14px var(--border)' : 'none' }}
      role="switch" aria-checked={on}>
      <span className="absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform duration-300"
        style={{ left: on ? 'calc(100% - 1.25rem)' : '0.25rem' }} />
    </button>
  )
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-bold uppercase tracking-[0.12em] mb-1.5" style={{ color: 'var(--muted-foreground)' }}>
      {children}
    </p>
  )
}

/** A labelled on/off switch. Changes are staged locally and persisted on Save. */
function ToggleRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div
      className="flex items-center gap-3 rounded-xl px-4 py-3"
      style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>
          {label}
        </p>
        {hint && (
          <p className="mt-0.5 text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
            {hint}
          </p>
        )}
      </div>
      {/* Flex-based knob rather than absolute positioning — the latter escaped
          the track. The off-state track needs its own visible fill, since
          `--border` is nearly invisible against the card in dark mode. */}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors disabled:opacity-40"
        style={{
          background: checked ? 'var(--accent-sky)' : 'var(--muted-foreground)',
          justifyContent: checked ? 'flex-end' : 'flex-start',
          cursor: disabled ? 'not-allowed' : 'pointer',
        }}
      >
        <span className="block size-4 rounded-full bg-white shadow-sm transition-all" />
      </button>
    </div>
  )
}

function FieldInput({ label, hint, ...props }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <Label>{label}</Label>
      <input {...props}
        className="w-full rounded-xl px-3 py-2.5 text-sm focus:outline-none transition-all"
        style={{ background: 'var(--muted)', border: '1px solid var(--border)', color: 'var(--foreground)' }} />
      {hint && <p className="text-[11px] mt-1" style={{ color: 'var(--muted-foreground)' }}>{hint}</p>}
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
            ? { background: 'var(--muted)', border: '1px solid var(--border)' }
            : { background: 'var(--muted)', border: '1px solid var(--border)' }}>
          {a.possible
            ? <CheckCircle size={13} style={{ color: 'var(--accent-sky)' }} className="shrink-0" />
            : <AlertTriangle size={13} style={{ color: 'var(--accent-sky)' }} className="shrink-0" />}
          <div className="flex-1 min-w-0">
            <span className="text-xs font-semibold" style={{ color: a.possible ? 'var(--accent-sky)' : 'var(--accent-sky)' }}>{a.course}</span>
            <span className="text-xs ml-1.5" style={{ color: 'var(--muted-foreground)' }}>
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
  const [saveError, setSaveError] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [newOverride, setNewOverride] = useState<ExamOverride>({ courseCode: '', date: '' })
  // Shared with Home/Calendar/Workflows — saving here updates them instantly.
  const {
    settings,
    loading: settingsLoading,
    googleConnected,
    setLocal: setSettings,
    save,
    refresh: loadSettings,
  } = useStudySettings()

  async function saveSettings() {
    setSaving(true)
    setSaveError(false)
    // A failed save must NOT show "Saved!" — surface it so the user knows
    // their changes did not persist.
    const ok = await save()
    setSaving(false)
    if (ok) {
      setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } else {
      setSaveError(true)
      setTimeout(() => setSaveError(false), 5000)
    }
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
      <div className="p-5 md:p-8 flex flex-col gap-6 pb-28 md:pb-10">

        <PageHero
          eyebrow="Preferences"
          title="Settings"
          description="Configure your study schedule, daily briefing time, exam dates, and integrations."
          stats={
            // Show placeholders until the real values land — a plausible-but-
            // wrong "1h" that flips a second later reads as a bug.
            settingsLoading ? (
              <>
                <StatPill label="Study / day" value="—" />
                <StatPill label="Google" value="—" />
                <StatPill label="Email" value="—" />
                <StatPill label="Overrides" value="—" />
              </>
            ) : (
              <>
                <StatPill label="Study / day" value={`${hrs}h`} />
                <StatPill label="Google" value={googleConnected ? 'Connected' : 'Off'} />
                <StatPill label="Email" value={settings.morningEmailEnabled ? 'On' : 'Off'} />
                <StatPill label="Overrides" value={settings.examDateOverrides.length} />
              </>
            )
          }
        />

        <div className="w-full">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">

            {/* ── LEFT COLUMN ─────────────────────────────────────────── */}
            <div className="flex flex-col gap-6">

              {/* Card 1: Account */}
              <div className="rounded-xl overflow-hidden" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
                <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid var(--border)', background: 'var(--muted)' }}>
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'var(--border)', border: '1px solid var(--border)' }}>
                      <User size={13} style={{ color: 'var(--accent-sky)' }} />
                    </div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>Account</p>
                  </div>
                  <button onClick={handleSignOut} disabled={signingOut}
                    className="flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg transition-all hover:opacity-80"
                    style={{ background: 'var(--muted)', color: 'var(--accent-sky)', border: '1px solid var(--border)' }}>
                    <LogOut size={11} /> {signingOut ? 'Signing out…' : 'Sign out'}
                  </button>
                </div>
                <div className="px-6 py-5">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 text-lg font-bold"
                      style={{ background: 'linear-gradient(135deg,var(--accent-sky),var(--accent-sky))', color: '#fff' }}>
                      {(ctx?.student?.fullName ?? ctx?.student?.name ?? 'U')[0].toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-base font-semibold truncate" style={{ color: 'var(--foreground)' }}>
                        {ctx?.student?.fullName ?? ctx?.student?.name ?? '—'}
                      </p>
                      <p className="text-xs truncate mt-0.5" style={{ color: 'var(--muted-foreground)' }}>{ctx?.student?.email ?? '—'}</p>
                    </div>
                  </div>
                  {ctx?.student && (
                    <div className="flex flex-wrap gap-2 mt-4 pt-4" style={{ borderTop: '1px solid var(--border)' }}>
                      {[
                        ctx.student.department,
                        ctx.student.semester != null && `Semester ${ctx.student.semester}`,
                        ctx.student.section,
                        ctx.student.cgpa && `CGPA ${ctx.student.cgpa}`,
                      ].filter(Boolean).map((tag) => (
                        <span key={String(tag)} className="text-xs font-medium px-3 py-1 rounded-full"
                          style={{ background: 'var(--muted)', border: '1px solid var(--border)', color: 'var(--accent-sky)' }}>
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Card 2: Study Schedule */}
              <div className="rounded-xl overflow-hidden" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
                <div className="flex items-center gap-3 px-6 py-4" style={{ borderBottom: '1px solid var(--border)', background: 'var(--muted)' }}>
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'var(--border)', border: '1px solid var(--border)' }}>
                    <Clock size={13} style={{ color: 'var(--accent-sky)' }} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>Study Schedule</p>
                    <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Daily hours and preferred start time</p>
                  </div>
                </div>
                <div className="px-6 py-5 flex flex-col gap-5">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--muted-foreground)' }}>Study hours per day</p>
                      <span className="text-sm font-bold px-3 py-0.5 rounded-full"
                        style={{ background: 'var(--border)', color: 'var(--accent-sky)', border: '1px solid var(--border)' }}>
                        {settingsLoading ? '—' : `${hrs}h / day`}
                      </span>
                    </div>
                    <input type="range" min={0.5} max={12} step={0.5} value={hrs}
                      disabled={settingsLoading}
                      onChange={(e) => setSettings((s) => ({ ...s, studyHoursPerDay: parseFloat(e.target.value) }))}
                      className="w-full disabled:opacity-40" style={{ accentColor: 'var(--accent-sky)' }} />
                    <div className="flex justify-between text-[11px] mt-1.5" style={{ color: 'var(--muted-foreground)' }}>
                      <span>30 min</span><span>6 h</span><span>12 h</span>
                    </div>
                  </div>
                  <div style={{ borderTop: '1px solid var(--border)' }} />
                  <FieldInput label="Preferred study start time" type="time"
                    value={settingsLoading ? '' : settings.preferredStartTime}
                    disabled={settingsLoading}
                    onChange={(e) => setSettings((s) => ({ ...s, preferredStartTime: e.target.value }))}
                    hint="Study blocks on your calendar and daily plan start from this time" />
                  <FeasibilityAlert ctx={ctx} hoursPerDay={hrs} examOverrides={settings.examDateOverrides} />
                </div>
              </div>

              {/* Card 3: Exam Date Overrides */}
              <div className="rounded-xl overflow-hidden" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
                <div className="flex items-center gap-3 px-6 py-4" style={{ borderBottom: '1px solid var(--border)', background: 'var(--muted)' }}>
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'var(--border)', border: '1px solid var(--border)' }}>
                    <BarChart2 size={13} style={{ color: 'var(--accent-sky)' }} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>Exam Date Overrides</p>
                    <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Manually pin exam dates per course</p>
                  </div>
                </div>
                <div className="px-6 py-5 flex flex-col gap-4">
                  {settings.examDateOverrides.length > 0 ? (
                    <ul className="flex flex-col gap-2">
                      {settings.examDateOverrides.map((o, i) => (
                        <li key={i} className="flex items-center gap-3 rounded-lg px-4 py-3"
                          style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                          <span className="text-xs font-bold px-2.5 py-1 rounded-md"
                            style={{ background: 'var(--muted)', color: 'var(--accent-sky)', border: '1px solid var(--border)' }}>
                            {o.courseCode}
                          </span>
                          <span className="flex-1 text-sm" style={{ color: 'var(--foreground)' }}>
                            {new Date(o.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                          </span>
                          <button onClick={() => setSettings((s) => ({ ...s, examDateOverrides: s.examDateOverrides.filter((_, idx) => idx !== i) }))}
                            className="p-1.5 rounded-lg transition-all hover:opacity-80"
                            style={{ color: 'var(--muted-foreground)', background: 'var(--muted)', border: '1px solid var(--border)' }}>
                            <Trash2 size={12} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm py-1" style={{ color: 'var(--muted-foreground)' }}>No overrides set — add one below.</p>
                  )}

                  <div style={{ borderTop: '1px solid var(--border)' }} />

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
                    style={{ background: 'linear-gradient(135deg,var(--accent-sky),#F97316)', color: '#0F172A' }}>
                    <Plus size={14} /> Add Override
                  </button>

                  {ctx?.courses && ctx.courses.length > 0 && (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--muted-foreground)' }}>Quick-fill</p>
                      <div className="flex flex-wrap gap-1.5">
                        {ctx.courses.map((c) => (
                          <button key={c.code} onClick={() => setNewOverride((n) => ({ ...n, courseCode: c.code }))}
                            className="text-xs font-semibold px-3 py-1 rounded-full transition-all hover:opacity-80"
                            style={{ background: 'var(--muted)', border: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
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
              <div className="rounded-xl overflow-hidden" style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
                <div className="flex items-center gap-3 px-6 py-4" style={{ borderBottom: '1px solid var(--border)', background: 'var(--muted)' }}>
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'var(--border)', border: '1px solid var(--border)' }}>
                    <Zap size={13} style={{ color: 'var(--accent-sky)' }} />
                  </div>
                  <div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>Integrations & automation</p>
                    <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Email briefings + Google Calendar live together now</p>
                  </div>
                </div>
                <div className="px-6 py-5 flex flex-col gap-3">
                  <div className="flex items-center gap-3 rounded-xl px-4 py-3"
                    style={{ background: googleConnected ? 'var(--muted)' : 'var(--muted)', border: `1px solid ${googleConnected ? 'var(--border)' : 'var(--border)'}` }}>
                    <CheckCircle size={15} style={{ color: googleConnected ? 'var(--accent-sky)' : 'var(--muted-foreground)' }} className="shrink-0" />
                    <p className="text-xs flex-1" style={{ color: googleConnected ? 'var(--accent-sky)' : 'var(--muted-foreground)' }}>
                      {googleConnected ? 'Google connected' : 'Google not connected yet'}
                    </p>
                  </div>
                  {/* Briefing recipient. Without this the send fails with
                      "No email address available" and there was previously no
                      way to set it anywhere in the UI. */}
                  <FieldInput
                    label="Briefing email address"
                    type="email"
                    placeholder={ctx?.student?.email || 'you@example.com'}
                    value={settingsLoading ? '' : settings.morningEmailAddress}
                    disabled={settingsLoading}
                    onChange={(e) => setSettings((s) => ({ ...s, morningEmailAddress: e.target.value }))}
                    hint={
                      ctx?.student?.email
                        ? `Where briefings are sent. Leave blank to use your account email (${ctx.student.email}).`
                        : 'Where briefings and test runs are sent.'
                    }
                  />

                  {/* Real toggles. The "Email on / Calendar on" chips lower down
                      are status only — without these there was no way to enable
                      the daily briefing from this page. */}
                  <ToggleRow
                    label="Daily email briefing"
                    hint="Send the briefing automatically at your chosen time."
                    checked={settings.morningEmailEnabled}
                    disabled={settingsLoading}
                    onChange={(v) => setSettings((s) => ({ ...s, morningEmailEnabled: v }))}
                  />
                  <ToggleRow
                    label="Auto-push study plan to Calendar"
                    hint={
                      googleConnected
                        ? 'Add each day’s study blocks to Google Calendar.'
                        : 'Connect Google first — see Email & Calendar integrations below.'
                    }
                    checked={googleConnected && settings.calendarAutoPushEnabled}
                    disabled={settingsLoading || !googleConnected}
                    onChange={(v) => setSettings((s) => ({ ...s, calendarAutoPushEnabled: v }))}
                  />

                  <a href="/framer-agent/calendar"
                    className="flex items-center gap-3 w-full rounded-xl px-4 py-3 text-sm font-medium transition-all hover:opacity-90"
                    style={{ background: 'var(--muted)', border: '1px solid var(--border)', color: 'var(--foreground)' }}>
                    <Mail size={15} style={{ color: 'var(--accent-sky)' }} className="shrink-0" />
                    <span className="flex-1 font-semibold">Email & Calendar integrations</span>
                    <ChevronRight size={14} style={{ color: 'var(--muted-foreground)' }} />
                  </a>
                  <a href="/framer-agent/workflows"
                    className="flex items-center gap-3 w-full rounded-xl px-4 py-3 text-sm font-medium transition-all hover:opacity-90"
                    style={{ background: 'var(--muted)', border: '1px solid var(--border)', color: 'var(--foreground)' }}>
                    <Zap size={15} style={{ color: 'var(--accent-sky)' }} className="shrink-0" />
                    <span className="flex-1 font-semibold">Workflow automation builder</span>
                    <ChevronRight size={14} style={{ color: 'var(--muted-foreground)' }} />
                  </a>
                </div>
              </div>

              {/* Card: Appearance & agent status (moved here from the sidebar). */}
              <div className="rounded-xl px-6 py-5"
                style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
                <p className="text-sm font-semibold mb-4" style={{ color: 'var(--foreground)' }}>Appearance & status</p>

                {/* Dark mode toggle */}
                <button onClick={toggle}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl mb-4 transition-all hover:opacity-90"
                  style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                  <span className="flex items-center gap-2.5">
                    {dark ? <Sun size={15} style={{ color: 'var(--accent-sky)' }} /> : <Moon size={15} style={{ color: 'var(--accent-sky)' }} />}
                    <span className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>{dark ? 'Light mode' : 'Dark mode'}</span>
                  </span>
                  <span className="text-[11px]" style={{ color: 'var(--muted-foreground)' }}>{dark ? 'On' : 'Off'}</span>
                </button>

                {/* Agent status — reflects what's actually enabled. */}
                <div className="rounded-xl p-3.5" style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                  <div className="flex items-center gap-2 mb-2.5">
                    <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: 'var(--accent-sky)', animation: 'pulse-slow 2s ease-in-out infinite' }} />
                    <p className="text-[11px] font-semibold" style={{ color: 'var(--muted-foreground)' }}>Agent online</p>
                  </div>
                  <div className="flex gap-1.5 flex-wrap">
                    {[
                      { label: 'Calendar', on: googleConnected && settings.calendarAutoPushEnabled },
                      { label: 'Email', on: settings.morningEmailEnabled },
                    ].map((s) => (
                      <span key={s.label}
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-md"
                        style={{
                          background: s.on ? 'var(--muted)' : 'var(--muted)',
                          border: `1px solid ${s.on ? 'var(--border)' : 'var(--border)'}`,
                          color: s.on ? 'var(--accent-sky)' : 'var(--muted-foreground)',
                        }}>
                        {s.label} {s.on ? 'on' : 'off'}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Card 6: Push Notifications (compact info card) */}
              <div className="rounded-xl px-6 py-4 flex items-center gap-4"
                style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
                <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ background: 'var(--muted)', border: '1px solid var(--border)' }}>
                  <Bell size={15} style={{ color: 'var(--accent-sky)' }} />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold" style={{ color: 'var(--foreground)' }}>Push Notifications</p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--muted-foreground)' }}>Available when Framer is installed as a PWA</p>
                </div>
                <Zap size={14} style={{ color: 'var(--accent-sky)' }} className="shrink-0 opacity-50" />
              </div>

              {/* Save button */}
              <button onClick={saveSettings} disabled={saving}
                className="flex items-center justify-center gap-2 w-full rounded-xl px-5 py-4 text-sm font-bold transition-all hover:opacity-90 disabled:opacity-60"
                style={{
                  background: saveError
                    ? 'linear-gradient(135deg,var(--accent-sky),var(--accent-sky))'
                    : 'linear-gradient(135deg,var(--accent-sky),var(--accent-sky))',
                  color: '#fff',
                  boxShadow: saveError ? '0 4px 24px var(--border)' : '0 4px 24px var(--border)',
                }}>
                {saveError
                  ? <><AlertTriangle size={16} /> Couldn&apos;t save — try again</>
                  : saved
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
