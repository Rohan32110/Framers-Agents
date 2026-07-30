'use client'
export const dynamic = 'force-dynamic'

import { useState, useEffect } from 'react'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import { KnowledgeGraph } from '@/components/framer-agent/knowledge-graph'
import { PageHero, StatPill } from '@/components/framer-agent/page-hero'
import { Network, AlertCircle } from 'lucide-react'

export default function KnowledgeGraphPage() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const { ctx, loading, error, retry } = useStudentData()

  if (!mounted) return <div className="min-h-screen" style={{ background: 'var(--background)' }} />

  return (
    <AppShell>
      <div className="flex flex-col h-full">
        {/* Header — compact to leave maximum space for the graph */}
        <div className="px-5 md:px-6 pt-4 pb-2 shrink-0">
          <PageHero
            Icon={Network}
            eyebrow="Visualize"
            title="Knowledge Map"
            description={`${ctx?.courses?.length ?? 0} courses · ${ctx?.courses?.reduce((s, c) => s + (c.totalTopics ?? 0), 0) ?? 0} topics — zoom in to explore every subtopic and track completion.`}
            accentColor="cyan"
            className="min-h-0!"
            stats={
              <>
                <StatPill value={ctx?.courses?.length ?? 0} label="Courses" valueColor="var(--accent-sky)" />
                <StatPill value={ctx?.courses?.reduce((s, c) => s + (c.completedTopics ?? 0), 0) ?? 0} label="Topics Done" valueColor="var(--accent-sky)" />
                <StatPill value={ctx?.courses?.reduce((s, c) => s + (c.totalTopics ?? 0), 0) ?? 0} label="Total Topics" valueColor="var(--accent-sky)" />
              </>
            }
          />
        </div>

        {loading && (
          <div className="flex-1 flex items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-2 rounded-full animate-spin"
                style={{ borderColor: 'var(--border)', borderTopColor: 'var(--accent-sky)' }} />
              <p className="text-sm" style={{ color: 'var(--muted-foreground)' }}>Building knowledge graph...</p>
            </div>
          </div>
        )}

        {error && !loading && (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 text-center">
            <AlertCircle className="w-8 h-8" style={{ color: 'var(--danger-text)' }} />
            <p className="text-sm max-w-sm" style={{ color: 'var(--muted-foreground)' }}>{error}</p>
            <button
              onClick={retry}
              className="text-sm font-medium px-5 py-2.5 rounded-lg transition-colors text-white"
              style={{ background: 'var(--accent-sky)' }}
            >
              Retry
            </button>
          </div>
        )}

        {ctx && !loading && (
          <div className="flex-1 overflow-hidden">
            <KnowledgeGraph courses={ctx.courses ?? []} />
          </div>
        )}
      </div>
    </AppShell>
  )
}
