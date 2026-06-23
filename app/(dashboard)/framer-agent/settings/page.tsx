'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createFrameditClient } from '@/lib/framedit-client'
import { AppShell } from '@/components/framer-agent/app-shell'
import { useStudentData } from '@/hooks/use-student-data'
import { daysUntilDate } from '@/lib/utils'
import {
  LogOut, User, Bell, Calendar, BookOpen, ExternalLink, CheckCircle,
  Clock, Plus, Trash2, AlertTriangle, Save, Mail, BarChart2
} from 'lucide-react'

// ── Types ──────────────────────────────────────────────────────────────────────

interface ExamOverride {
  courseCode: string
  date: string
}

interface StudySettingsState {
  studyHoursPerDay: number
  preferredStartTime: string
  morningBriefingTime: string
  morningEmailEnabled: boolean
  morningEmailAddress: string
  examDateOverrides: ExamOverride[]
}

// ── Section wrapper ───────────────────────────────────────────────────────────

function SettingSection({
  icon: Icon,
  title,
  subtitle,
  children,
}: {
  icon: React.ElementType
  title: string
  subtitle?: string
  children: React.ReactNode
}) {
  return (
    <section className="bg-white border border-border rounded-2xl overflow-hidden">
      <div className="flex items-start gap-3 px-5 py-4 border-b border-border bg-muted/30">
        <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
          <Icon size={14} className="text-primary" />
        </div>
        <div>
          <p className="text-foreground text-sm font-semibold">{title}</p>
          {subtitle && <p className="text-muted-foreground text-xs mt-0.5">{subtitle}</p>}
        </div>
      </div>
      <div className="p-5">{children}</div>
    </section>
  )
}

// ── Feasibility analyser ──────────────────────────────────────────────────────

function FeasibilityAlert({
  ctx,
  hoursPerDay,
  examOverrides,
}: {
  ctx: ReturnType<typeof useStudentData>['ctx']
  hoursPerDay: number
  examOverrides: ExamOverride[]
}) {
  if (!ctx || ctx.courses.length === 0) return null

  const alerts: Array<{ course: string; daysLeft: number; hoursNeeded: number; possible: boolean }> = []

  ctx.courses.forEach((course) => {
    const incomplete = (course.topics ?? []).filter((t) => !t.completed).length
    if (incomplete === 0) return

    // Find exam date: check override first, then upcomingEvents
    let examDate: Date | null = null
    const override = examOverrides.find((o) => o.courseCode === course.code)
    if (override?.date) {
      examDate = new Date(override.date)
    } else {
      const event = ctx.upcomingEvents?.find(
        (e) => (e.eventType === 'exam' || e.eventType === 'ct') &&
          e.description.toLowerCase().includes(course.code.toLowerCase())
      )
      if (event?.date) examDate = new Date(event.date)
    }

    if (!examDate) return
    const daysLeft = daysUntilDate(examDate)
    if (daysLeft <= 0) return

    // Rough estimate: 30 min per subtopic
    const hoursNeeded = incomplete * 0.5
    const availableHours = daysLeft * hoursPerDay
    alerts.push({ course: course.code, daysLeft, hoursNeeded, possible: availableHours >= hoursNeeded })
  })

  if (alerts.length === 0) return null

  const danger = alerts.filter((a) => !a.possible)
  const safe = alerts.filter((a) => a.possible)

  return (
    <div className="flex flex-col gap-2">
      {danger.map((a) => (
        <div key={a.course} className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
          <AlertTriangle size={15} className="text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-red-700">{a.course}: Not enough study time</p>
            <p className="text-xs text-red-600 mt-0.5">
              Need ~{a.hoursNeeded.toFixed(1)}h but only {(a.daysLeft * (hoursPerDay)).toFixed(1)}h available
              ({a.daysLeft} days left). Add at least {Math.ceil((a.hoursNeeded - a.daysLeft * hoursPerDay) / a.daysLeft * 10) / 10}h/day more.
            </p>
          </div>
        </div>
      ))}
      {safe.map((a) => (
        <div key={a.course} className="flex items-start gap-3 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
          <CheckCircle size={15} className="text-emerald-500 shrink-0 mt-0.5" />
          <p className="text-sm text-emerald-700">
            <span className="font-semibold">{a.course}:</span> Feasible — {a.daysLeft} days, ~{a.hoursNeeded.toFixed(1)}h needed
          </p>
        </div>
      ))}
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SettingsPage() {
  const { ctx, accessToken } = useStudentData()
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const [settings, setSettings] = useState<StudySettingsState>({
    studyHoursPerDay: 1.0,
    preferredStartTime: '08:00',
    morningBriefingTime: '08:00',
    morningEmailEnabled: false,
    morningEmailAddress: '',
    examDateOverrides: [],
  })
  const [newOverride, setNewOverride] = useState<ExamOverride>({ courseCode: '', date: '' })
  const [googleConnected, setGoogleConnected] = useState(false)

  // Load settings from API on mount
  const loadSettings = useCallback(async () => {
    if (!accessToken) return
    try {
      const res = await fetch('/api/study-settings', {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (res.ok) {
        const data = await res.json()
        setSettings({
          studyHoursPerDay: data.studyHoursPerDay ?? 1.0,
          preferredStartTime: data.preferredStartTime ?? '08:00',
          morningBriefingTime: data.morningBriefingTime ?? '08:00',
          morningEmailEnabled: data.morningEmailEnabled ?? false,
          morningEmailAddress: data.morningEmailAddress ?? '',
          examDateOverrides: data.examDateOverrides ?? [],
        })
        setGoogleConnected(!!data.googleTokens)
      }
    } catch {
      // Use defaults
    }
  }, [accessToken])

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  async function saveSettings() {
    if (!accessToken) return
    setSaving(true)
    try {
      await fetch('/api/study-settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(settings),
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch {
      // ignore
    } finally {
      setSaving(false)
    }
  }

  async function handleSignOut() {
    setSigningOut(true)
    try {
      const supabase = createFrameditClient()
      await supabase.auth.signOut()
      router.replace('/login')
    } catch {
      setSigningOut(false)
    }
  }

  function addExamOverride() {
    if (!newOverride.courseCode || !newOverride.date) return
    setSettings((s) => ({
      ...s,
      examDateOverrides: [...s.examDateOverrides, { ...newOverride }],
    }))
    setNewOverride({ courseCode: '', date: '' })
  }

  function removeOverride(i: number) {
    setSettings((s) => ({
      ...s,
      examDateOverrides: s.examDateOverrides.filter((_, idx) => idx !== i),
    }))
  }

  const minHours = 0.5
  const hrsDisplay = settings.studyHoursPerDay < minHours ? minHours : settings.studyHoursPerDay

  return (
    <AppShell>
      <div className="p-5 md:p-8 flex flex-col gap-5 pb-28 md:pb-10 max-w-2xl">
        <header>
          <h1 className="text-xl font-bold text-foreground">Settings</h1>
          <p className="text-muted-foreground text-sm mt-1">Manage your Framer Agent preferences and automations</p>
        </header>

        {/* Account */}
        <SettingSection icon={User} title="Account">
          <div className="flex flex-col gap-1">
            <p className="text-foreground text-sm font-medium">
              {ctx?.student?.fullName ?? ctx?.student?.name ?? '—'}
            </p>
            <p className="text-muted-foreground text-xs">{ctx?.student?.email ?? '—'}</p>
            <p className="text-muted-foreground text-xs mt-1.5 flex gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 bg-muted rounded-full px-2 py-0.5">
                {ctx?.student?.department}
              </span>
              <span className="inline-flex items-center gap-1 bg-muted rounded-full px-2 py-0.5">
                Semester {ctx?.student?.semester}
              </span>
              <span className="inline-flex items-center gap-1 bg-muted rounded-full px-2 py-0.5">
                {ctx?.student?.section}
              </span>
              {ctx?.student?.cgpa && (
                <span className="inline-flex items-center gap-1 bg-muted rounded-full px-2 py-0.5">
                  CGPA {ctx.student.cgpa}
                </span>
              )}
            </p>
          </div>
        </SettingSection>

        {/* Study Timeline */}
        <SettingSection
          icon={Clock}
          title="Study Timeline"
          subtitle="Set your daily study hours. The agent uses this to build realistic plans and warn you if you won't finish in time."
        >
          <div className="flex flex-col gap-5">
            {/* Hours per day slider */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-medium text-foreground">Study hours per day</label>
                <span className="text-sm font-bold text-primary px-2.5 py-0.5 bg-primary/8 rounded-full">
                  {hrsDisplay}h / day
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={12}
                step={0.5}
                value={hrsDisplay}
                onChange={(e) => setSettings((s) => ({ ...s, studyHoursPerDay: parseFloat(e.target.value) }))}
                className="w-full accent-primary"
              />
              <div className="flex justify-between text-[11px] text-muted-foreground mt-1">
                <span>30 min (min)</span>
                <span>6h</span>
                <span>12h (max)</span>
              </div>
              {settings.studyHoursPerDay < minHours && (
                <p className="text-xs text-amber-600 mt-2 flex items-center gap-1.5">
                  <AlertTriangle size={12} />
                  Minimum is 30 minutes per day. The agent cannot make a plan with less.
                </p>
              )}
            </div>

            {/* Preferred start time */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1.5">
                  Preferred start time
                </label>
                <input
                  type="time"
                  value={settings.preferredStartTime}
                  onChange={(e) => setSettings((s) => ({ ...s, preferredStartTime: e.target.value }))}
                  className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1.5">
                  Morning briefing time
                </label>
                <input
                  type="time"
                  value={settings.morningBriefingTime}
                  onChange={(e) => setSettings((s) => ({ ...s, morningBriefingTime: e.target.value }))}
                  className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>

            {/* Feasibility analysis */}
            {ctx && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest mb-2">
                  Feasibility analysis
                </p>
                <FeasibilityAlert
                  ctx={ctx}
                  hoursPerDay={hrsDisplay}
                  examOverrides={settings.examDateOverrides}
                />
                {ctx.courses.every((c) => {
                  const event = ctx.upcomingEvents?.find(
                    (e) => e.description.toLowerCase().includes(c.code.toLowerCase())
                  )
                  return !event
                }) && settings.examDateOverrides.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Add exam dates below to see whether your study time is sufficient.
                  </p>
                )}
              </div>
            )}
          </div>
        </SettingSection>

        {/* Manual exam dates */}
        <SettingSection
          icon={BarChart2}
          title="Exam Date Overrides"
          subtitle="Manually set exam dates per course. The agent uses these for feasibility checks and daily plan prioritisation."
        >
          <div className="flex flex-col gap-3">
            {settings.examDateOverrides.length > 0 && (
              <ul className="flex flex-col gap-1.5">
                {settings.examDateOverrides.map((o, i) => (
                  <li key={i} className="flex items-center gap-3 bg-muted/40 rounded-xl px-3 py-2">
                    <span className="text-sm font-medium text-foreground flex-1">{o.courseCode}</span>
                    <span className="text-xs text-muted-foreground">{new Date(o.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                    <button onClick={() => removeOverride(i)} className="text-muted-foreground hover:text-red-500 transition-colors">
                      <Trash2 size={13} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <label className="text-xs font-medium text-muted-foreground block mb-1">Course code</label>
                <input
                  type="text"
                  placeholder={ctx?.courses?.[0]?.code ?? 'e.g. CSE301'}
                  value={newOverride.courseCode}
                  onChange={(e) => setNewOverride((n) => ({ ...n, courseCode: e.target.value.toUpperCase() }))}
                  className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted-foreground"
                />
              </div>
              <div className="flex-1">
                <label className="text-xs font-medium text-muted-foreground block mb-1">Exam date</label>
                <input
                  type="date"
                  value={newOverride.date}
                  onChange={(e) => setNewOverride((n) => ({ ...n, date: e.target.value }))}
                  className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
              <button
                onClick={addExamOverride}
                disabled={!newOverride.courseCode || !newOverride.date}
                className="flex items-center gap-1.5 bg-primary text-primary-foreground rounded-lg px-3 py-2 text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
              >
                <Plus size={14} />
                Add
              </button>
            </div>

            {ctx?.courses && ctx.courses.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-1">
                {ctx.courses.map((c) => (
                  <button
                    key={c.code}
                    onClick={() => setNewOverride((n) => ({ ...n, courseCode: c.code }))}
                    className="text-xs px-2 py-1 rounded-full bg-muted hover:bg-primary/10 hover:text-primary text-muted-foreground transition-colors font-medium"
                  >
                    {c.code}
                  </button>
                ))}
              </div>
            )}
          </div>
        </SettingSection>

        {/* Morning email */}
        <SettingSection
          icon={Mail}
          title="Morning Study Briefing"
          subtitle="Get an automated email at your chosen time every morning with today's study plan, urgent deadlines, and progress."
        >
          <div className="flex flex-col gap-4">
            <label className="flex items-center gap-3 cursor-pointer">
              <div
                onClick={() => setSettings((s) => ({ ...s, morningEmailEnabled: !s.morningEmailEnabled }))}
                className={`relative w-10 h-6 rounded-full transition-colors ${
                  settings.morningEmailEnabled ? 'bg-primary' : 'bg-muted'
                }`}
              >
                <span
                  className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                    settings.morningEmailEnabled ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </div>
              <span className="text-sm font-medium text-foreground">
                {settings.morningEmailEnabled ? 'Daily email enabled' : 'Daily email disabled'}
              </span>
            </label>

            {settings.morningEmailEnabled && (
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1.5">
                  Send briefing to
                </label>
                <input
                  type="email"
                  placeholder={ctx?.student?.email ?? 'your@email.com'}
                  value={settings.morningEmailAddress}
                  onChange={(e) => setSettings((s) => ({ ...s, morningEmailAddress: e.target.value }))}
                  className="w-full border border-border rounded-lg px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted-foreground"
                />
                <p className="text-xs text-muted-foreground mt-1.5">
                  Email is sent at {settings.morningBriefingTime} every day. Change the time in Study Timeline above.
                </p>
              </div>
            )}
          </div>
        </SettingSection>

        {/* Google integrations */}
        <SettingSection
          icon={Calendar}
          title="Google Integrations"
          subtitle="Connect to automatically push study events to Google Calendar, save plans to Drive, and log progress in Sheets."
        >
          <div className="flex flex-col gap-4">
            {googleConnected ? (
              <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-sm">
                <CheckCircle size={15} />
                <span className="font-medium">Google account connected</span>
              </div>
            ) : (
              <a
                href="/api/auth/google"
                className="flex items-center justify-center gap-2 w-full bg-white border border-border hover:border-primary/40 hover:bg-primary/3 text-foreground text-sm font-medium rounded-xl px-4 py-3 transition-colors"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </svg>
                Connect Google Account
                <ExternalLink size={13} className="text-muted-foreground ml-auto" />
              </a>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { name: 'Calendar', desc: 'Study blocks & exam dates', icon: Calendar },
                { name: 'Gmail', desc: 'Morning briefings', icon: Mail },
                { name: 'Drive', desc: 'Save syllabus & plans', icon: BookOpen },
                { name: 'Sheets', desc: 'Progress tracking log', icon: BarChart2 },
              ].map(({ name, desc, icon: Icon }) => (
                <div
                  key={name}
                  className={`flex flex-col gap-1.5 rounded-xl border px-3 py-3 ${
                    googleConnected
                      ? 'border-emerald-200 bg-emerald-50/50'
                      : 'border-border bg-muted/30'
                  }`}
                >
                  <Icon size={15} className={googleConnected ? 'text-emerald-600' : 'text-muted-foreground'} />
                  <span className={`text-xs font-semibold ${googleConnected ? 'text-emerald-700' : 'text-foreground'}`}>
                    {name}
                  </span>
                  <span className="text-[11px] text-muted-foreground leading-relaxed">{desc}</span>
                  <span className={`text-[10px] font-medium mt-0.5 ${googleConnected ? 'text-emerald-600' : 'text-muted-foreground/60'}`}>
                    {googleConnected ? 'Active' : 'Not connected'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </SettingSection>

        {/* Notifications (existing push) */}
        <SettingSection icon={Bell} title="Push Notifications">
          <p className="text-muted-foreground text-sm">
            Browser push notifications for urgent exam alerts. Available when the app is installed as a PWA.
          </p>
        </SettingSection>

        {/* Save button */}
        <button
          onClick={saveSettings}
          disabled={saving}
          className="flex items-center justify-center gap-2 w-full bg-primary text-primary-foreground rounded-2xl px-5 py-3.5 text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60"
        >
          {saved ? (
            <>
              <CheckCircle size={16} />
              Settings saved
            </>
          ) : (
            <>
              <Save size={16} />
              {saving ? 'Saving...' : 'Save settings'}
            </>
          )}
        </button>

        {/* Sign out */}
        <button
          onClick={handleSignOut}
          disabled={signingOut}
          className="flex items-center gap-3 w-full bg-white border border-red-200 text-red-600 hover:bg-red-50 rounded-2xl px-5 py-4 text-sm font-medium transition-colors disabled:opacity-50"
        >
          <LogOut size={16} />
          {signingOut ? 'Signing out...' : 'Sign out'}
        </button>
      </div>
    </AppShell>
  )
}
