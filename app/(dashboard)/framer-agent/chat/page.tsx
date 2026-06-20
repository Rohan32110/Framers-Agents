'use client'

import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import { AgentChat } from '@/components/framer-agent/agent-chat'

export default function ChatPage() {
  const { ctx, loading } = useStudentData()

  return (
    <AppShell>
      <div className="flex flex-col h-full">
        <AgentChat initialContext={ctx} loading={loading} />
      </div>
    </AppShell>
  )
}
