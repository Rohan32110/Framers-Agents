'use client'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import { AgentChat } from '@/components/framer-agent/agent-chat'

interface ExamOverride {
  courseCode: string
  date: string
}

interface StudySettings {
  studyHoursPerDay: number
  examDateOverrides: ExamOverride[]
}

export default function ChatPage() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const { ctx, loading, accessToken } = useStudentData()
  const searchParams = useSearchParams()
  const initialPrompt = searchParams.get('prompt') ?? undefined

  const [studySettings, setStudySettings] = useState<StudySettings | null>(null)

  // Load study settings once we have an access token
  useEffect(() => {
    if (!accessToken) return
    fetch('/api/study-settings', {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (data) {
          setStudySettings({
            studyHoursPerDay: data.studyHoursPerDay ?? 1.0,
            examDateOverrides: data.examDateOverrides ?? [],
          })
        }
      })
      .catch(() => {/* non-fatal */})
  }, [accessToken])

  if (!mounted) return <div className="min-h-screen bg-background" />

  return (
    <AppShell>
      <div className="flex flex-col h-full">
        <AgentChat
          initialContext={ctx}
          loading={loading}
          initialPrompt={initialPrompt}
          studyHours={studySettings?.studyHoursPerDay}
          examOverrides={studySettings?.examDateOverrides}
        />
      </div>
    </AppShell>
  )
}
