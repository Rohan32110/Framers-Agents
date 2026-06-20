'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createFrameditClient } from '@/lib/framedit-client'
import { fetchStudentContext } from '@/lib/framedit-api'
import type { StudentContext } from '@/lib/framedit-api'
import { AgentChat } from '@/components/framer-agent/agent-chat'
import { Sparkles } from 'lucide-react'

export default function FramerAgentPage() {
  const router = useRouter()
  const [ctx, setCtx] = useState<StudentContext | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function init() {
      try {
        const supabase = createFrameditClient()
        const { data: { session } } = await supabase.auth.getSession()

        if (!session) {
          router.replace('/login')
          return
        }

        const context = await fetchStudentContext(session.access_token)
        setCtx(context)
      } catch {
        router.replace('/login')
      } finally {
        setLoading(false)
      }
    }

    init()
  }, [router])

  if (loading) {
    return (
      <div className="flex flex-col h-screen bg-white">
        <header className="flex items-center gap-3 px-5 h-14 border-b border-[#E8E8EC] shrink-0">
          <div className="w-9 h-9 rounded-xl bg-[#F7F7F8] animate-pulse" />
          <div className="flex flex-col gap-1.5">
            <div className="w-24 h-3.5 bg-[#E8E8EC] rounded animate-pulse" />
            <div className="w-36 h-3 bg-[#E8E8EC] rounded animate-pulse" />
          </div>
        </header>
        <div className="flex-1 flex flex-col gap-3 p-5">
          {[...Array(4)].map((_, i) => (
            <div
              key={i}
              className={`h-10 rounded-2xl bg-[#F7F7F8] animate-pulse ${i % 2 === 0 ? 'w-2/3' : 'w-1/2 self-end bg-[#6C63FF]/10'}`}
            />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-screen bg-white">
      {/* Header */}
      <header className="flex items-center justify-between px-5 h-14 border-b border-[#E8E8EC] bg-white shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#6C63FF] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="text-[15px] font-semibold text-[#0A0A0F] leading-tight">Framer</h1>
            <p className="text-[12px] text-[#6B6B7A] leading-tight">
              {ctx
                ? `${ctx.student.department} · Sem ${ctx.student.semester}`
                : 'Your academic buddy'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 rounded-full bg-[#10B981]" aria-hidden="true" />
          <span className="text-[12px] text-[#6B6B7A]">
            {ctx ? ctx.student.section : 'Active'}
          </span>
        </div>
      </header>

      {/* Chat */}
      <main className="flex-1 min-h-0">
        <AgentChat initialContext={ctx} />
      </main>
    </div>
  )
}
