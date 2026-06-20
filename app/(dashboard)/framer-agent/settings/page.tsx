'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createFrameditClient } from '@/lib/framedit-client'
import { AppShell } from '@/components/framer-agent/app-shell'
import { useStudentData } from '@/hooks/use-student-data'
import { LogOut, User, Bell } from 'lucide-react'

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

  return (
    <AppShell>
      <div className="p-5 md:p-8 flex flex-col gap-6 pb-28 md:pb-10 max-w-lg">
        <header>
          <h1 className="text-xl font-bold text-white">Settings</h1>
          <p className="text-[#8B8BA0] text-sm mt-1">Manage your Framer Agent preferences</p>
        </header>

        {/* Account */}
        <section className="bg-[#1A1A2E] border border-white/8 rounded-2xl overflow-hidden">
          <div className="flex items-center gap-3 p-4 border-b border-white/5">
            <div className="w-8 h-8 rounded-lg bg-[#6C63FF]/20 flex items-center justify-center shrink-0">
              <User size={15} className="text-[#9F99FF]" />
            </div>
            <p className="text-white text-sm font-medium">Account</p>
          </div>
          <div className="p-4 flex flex-col gap-1">
            <p className="text-white text-sm">{ctx?.student?.fullName ?? ctx?.student?.name ?? '—'}</p>
            <p className="text-[#8B8BA0] text-xs">{ctx?.student?.email ?? '—'}</p>
            <p className="text-[#8B8BA0] text-xs mt-1">
              {ctx?.student?.department} · Semester {ctx?.student?.semester} · {ctx?.student?.section}
            </p>
          </div>
        </section>

        {/* Notifications placeholder */}
        <section className="bg-[#1A1A2E] border border-white/8 rounded-2xl overflow-hidden">
          <div className="flex items-center gap-3 p-4 border-b border-white/5">
            <div className="w-8 h-8 rounded-lg bg-[#6C63FF]/20 flex items-center justify-center shrink-0">
              <Bell size={15} className="text-[#9F99FF]" />
            </div>
            <p className="text-white text-sm font-medium">Notifications</p>
          </div>
          <div className="p-4">
            <p className="text-[#8B8BA0] text-sm">Push notifications coming soon.</p>
          </div>
        </section>

        {/* Sign out */}
        <button
          onClick={handleSignOut}
          disabled={signingOut}
          className="flex items-center gap-3 w-full bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 rounded-2xl px-4 py-4 text-sm font-medium transition-colors disabled:opacity-50"
        >
          <LogOut size={16} />
          {signingOut ? 'Signing out...' : 'Sign out'}
        </button>
      </div>
    </AppShell>
  )
}
