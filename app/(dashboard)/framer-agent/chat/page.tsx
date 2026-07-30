'use client'
export const dynamic = 'force-dynamic'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import { AgentChat } from '@/components/framer-agent/agent-chat'
import { useStudySettings } from '@/components/framer-agent/study-settings-provider'

interface ExamOverride {
  courseCode: string
  date: string
}

interface StudySettings {
  studyHoursPerDay: number
  preferredStartTime: string
  examDateOverrides: ExamOverride[]
  preferredModel: string | null
}

export default function ChatPage() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const { ctx, loading, accessToken } = useStudentData()
  const searchParams = useSearchParams()
  const initialPrompt = searchParams.get('prompt') ?? undefined

  // Shared with Settings, so the agent always plans with the student's
  // current hours / start time / exam overrides.
  const { settings: studySettings } = useStudySettings()

  if (!mounted) return <div className="min-h-screen bg-background" />

  return (
    <AppShell>
      {/* No page hero here — the chat owns the full height, and the app header
          already names the page. A fixed hero above a flex-1 scroll area just
          steals vertical space from the conversation. */}
      <AgentChat
        initialContext={ctx}
        loading={loading}
        initialPrompt={initialPrompt}
        studyHours={studySettings?.studyHoursPerDay}
        preferredStartTime={studySettings?.preferredStartTime}
        examOverrides={studySettings?.examDateOverrides}
        preferredModel={studySettings?.preferredModel}
        accessToken={accessToken}
      />
    </AppShell>
  )
}
