import { createSupabaseServerClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { AgentChat } from '@/components/framer-agent/agent-chat'
import { getStudentContext } from '@/lib/agent/context'
import type { Message } from '@/components/framer-agent/message-bubble'

export const metadata: Metadata = {
  title: 'Framer Agent — Framedit',
  description: 'Your personal AI academic companion for IIUC',
}

export const dynamic = 'force-dynamic'

function SetupScreen() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-[#0A0A0F] text-white px-6 text-center gap-6">
      <div className="w-16 h-16 rounded-2xl bg-[#6C63FF] flex items-center justify-center text-3xl font-bold shadow-xl shadow-[#6C63FF]/30">
        F
      </div>
      <div className="flex flex-col gap-2 max-w-sm">
        <h1 className="text-2xl font-semibold tracking-tight">Framer Agent</h1>
        <p className="text-[#A0A0B0] text-sm leading-relaxed">
          Connect your Supabase project to get started. Add{' '}
          <code className="text-[#6C63FF] bg-[#6C63FF]/10 px-1.5 py-0.5 rounded text-xs">
            NEXT_PUBLIC_SUPABASE_URL
          </code>{' '}
          and{' '}
          <code className="text-[#6C63FF] bg-[#6C63FF]/10 px-1.5 py-0.5 rounded text-xs">
            NEXT_PUBLIC_SUPABASE_ANON_KEY
          </code>{' '}
          in your project settings under Vars.
        </p>
      </div>
      <div className="flex flex-col gap-2 w-full max-w-sm">
        <div className="bg-[#14141E] border border-white/8 rounded-xl px-4 py-3 text-left">
          <p className="text-[#A0A0B0] text-xs mb-1">Also required</p>
          <ul className="text-[#D0D0E0] text-sm space-y-1">
            <li>
              <code className="text-[#6C63FF] text-xs">GROQ_API_KEY</code> — Groq API key
            </li>
            <li>
              <code className="text-[#6C63FF] text-xs">SUPABASE_SERVICE_ROLE_KEY</code> — for cron
            </li>
            <li>
              <code className="text-[#6C63FF] text-xs">NEXT_PUBLIC_VAPID_PUBLIC_KEY</code> — push notifications
            </li>
            <li>
              <code className="text-[#6C63FF] text-xs">VAPID_PRIVATE_KEY</code> — push notifications
            </li>
          </ul>
        </div>
      </div>
    </div>
  )
}

function isFirstSessionToday(lastActive: string | null): boolean {
  if (!lastActive) return true
  const last = new Date(lastActive)
  const now = new Date()
  return (
    last.getFullYear() !== now.getFullYear() ||
    last.getMonth() !== now.getMonth() ||
    last.getDate() !== now.getDate()
  )
}

export default async function FramerAgentPage() {
  // Guard: show setup screen when Supabase env vars are not yet configured
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return <SetupScreen />
  }

  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  // Load student context + recent conversation history in parallel
  const [ctx, conversationsResult] = await Promise.all([
    getStudentContext(user.id),
    supabase
      .from('agent_conversations')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20),
  ])

  const rawMessages = (conversationsResult.data ?? []).reverse()

  const initialMessages: Message[] = rawMessages
    .filter((m: { role: string }) => m.role === 'user' || m.role === 'assistant')
    .map((m: { id: string; role: string; content: string; created_at: string }) => ({
      id: m.id,
      role: m.role as 'user' | 'assistant',
      content: m.content,
      timestamp: new Date(m.created_at),
    }))

  const showMorningCard = isFirstSessionToday(ctx?.agentMemory?.lastActive ?? null)

  return (
    <div className="flex flex-col h-screen bg-[#0A0A0F]">
      {/* Header */}
      <header className="flex items-center justify-between px-4 h-14 border-b border-white/5 bg-[#0A0A0F] flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-[#6C63FF] flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
            F
          </div>
          <div>
            <h1 className="text-white font-semibold text-sm leading-none">Framer Agent</h1>
            <p className="text-[#A0A0B0] text-xs mt-0.5">
              {ctx ? `${ctx.student.department} · Semester ${ctx.student.semester}` : 'Your academic buddy'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {ctx && (
            <div className="flex items-center gap-1.5 bg-[#14141E] border border-white/8 rounded-full px-3 py-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-green-400" aria-hidden="true" />
              <span className="text-[#A0A0B0] text-xs">{ctx.student.section}</span>
            </div>
          )}
        </div>
      </header>

      {/* Chat area — fills remaining space */}
      <main className="flex-1 min-h-0">
        <AgentChat
          initialContext={ctx}
          initialMessages={initialMessages}
          showMorningCard={showMorningCard}
        />
      </main>
    </div>
  )
}
