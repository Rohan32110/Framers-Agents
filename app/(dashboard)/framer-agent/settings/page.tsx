'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createFrameditClient } from '@/lib/framedit-client'
import { AppShell } from '@/components/framer-agent/app-shell'
import { useStudentData } from '@/hooks/use-student-data'
import { LogOut, User, Bell, Calendar, BookOpen, ExternalLink, CheckCircle } from 'lucide-react'

function SettingSection({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ElementType
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="bg-white border border-border rounded-2xl overflow-hidden card-shadow">
      <div className="flex items-center gap-3 px-5 py-4 border-b border-border bg-muted/30">
        <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
          <Icon size={14} className="text-primary" />
        </div>
        <p className="text-foreground text-sm font-semibold">{title}</p>
      </div>
      <div className="p-5">{children}</div>
    </section>
  )
}

export default function SettingsPage() {
  const { ctx } = useStudentData()
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)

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

  const googleConnected = false // Will be true once OAuth is set up

  return (
    <AppShell>
      <div className="p-5 md:p-8 flex flex-col gap-5 pb-28 md:pb-10 max-w-lg">
        <header>
          <h1 className="text-xl font-bold text-foreground">Settings</h1>
          <p className="text-muted-foreground text-sm mt-1">Manage your Framer Agent preferences</p>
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
            </p>
          </div>
        </SettingSection>

        {/* Google integrations */}
        <SettingSection icon={Calendar} title="Google Integrations">
          <div className="flex flex-col gap-3">
            <p className="text-muted-foreground text-xs leading-relaxed">
              Connect your Google account to let Framer push study blocks to Google Calendar, save plans to Drive, and send morning briefings via Gmail.
            </p>

            {googleConnected ? (
              <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-sm">
                <CheckCircle size={15} />
                <span className="font-medium">Google account connected</span>
              </div>
            ) : (
              <a
                href="/api/auth/google"
                className="flex items-center justify-center gap-2 w-full bg-white border border-border hover:border-primary/40 hover:bg-primary/3 text-foreground text-sm font-medium rounded-xl px-4 py-3 transition-colors card-shadow"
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

            <div className="grid grid-cols-3 gap-2 mt-1">
              {['Calendar', 'Drive', 'Gmail'].map((app) => (
                <div
                  key={app}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border px-3 py-3 text-center ${
                    googleConnected
                      ? 'border-emerald-200 bg-emerald-50'
                      : 'border-border bg-muted/40'
                  }`}
                >
                  <BookOpen
                    size={16}
                    className={googleConnected ? 'text-emerald-600' : 'text-muted-foreground'}
                  />
                  <span
                    className={`text-xs font-medium ${
                      googleConnected ? 'text-emerald-700' : 'text-muted-foreground'
                    }`}
                  >
                    {app}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </SettingSection>

        {/* Notifications placeholder */}
        <SettingSection icon={Bell} title="Notifications">
          <p className="text-muted-foreground text-sm">
            Morning briefing emails and exam alerts coming soon.
          </p>
        </SettingSection>

        {/* Sign out */}
        <button
          onClick={handleSignOut}
          disabled={signingOut}
          className="flex items-center gap-3 w-full bg-white border border-red-200 text-red-600 hover:bg-red-50 rounded-2xl px-5 py-4 text-sm font-medium transition-colors disabled:opacity-50 card-shadow"
        >
          <LogOut size={16} />
          {signingOut ? 'Signing out...' : 'Sign out'}
        </button>
      </div>
    </AppShell>
  )
}
