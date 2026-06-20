'use client'

import { useState, useEffect } from 'react'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import { AgentChat } from '@/components/framer-agent/agent-chat'

export default function ChatPage() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const { ctx, loading } = useStudentData()

  if (!mounted) return <div className="min-h-screen bg-[#0A0A0F]" />

  return (
    <AppShell>
      <div className="flex flex-col h-full">
        <AgentChat initialContext={ctx} loading={loading} />
      </div>
    </AppShell>
  )
}
