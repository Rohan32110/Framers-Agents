'use client'
export const dynamic = 'force-dynamic'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import { AgentChat } from '@/components/framer-agent/agent-chat'
import { PageHero, StatPill } from '@/components/framer-agent/page-hero'
import { MessageSquare } from 'lucide-react'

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
            preferredStartTime: data.preferredStartTime ?? '09:00',
            examDateOverrides: data.examDateOverrides ?? [],
            preferredModel: data.preferredModel ?? null,
          })
        }
      })
      .catch(() => {/* non-fatal */})
  }, [accessToken])

  if (!mounted) return <div className="min-h-screen bg-background" />

  return (
    <AppShell>
      <div className="flex flex-col h-full">
        <div className="px-5 md:px-8 pt-5 md:pt-6 shrink-0">
          <PageHero
            Icon={MessageSquare}
            eyebrow="Ask Framer"
            title="Agent Chat"
            description="Your AI study partner — knows your courses, exams, progress, and schedule. Ask for a plan, quiz, or explanation."
            accentColor="violet"
            stats={
              <>
                <StatPill value={ctx?.courses?.length ?? '—'} label="Courses" valueColor="#A78BFA" />
                <StatPill value={ctx?.upcomingEvents?.filter(e => e.eventType === 'exam' || e.eventType === 'ct').length ?? '—'} label="Exams" valueColor="#67E8F9" />
              </>
            }
          />
        </div>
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
      </div>
    </AppShell>
  )
}
