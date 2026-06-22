'use client'

import { useState, useEffect } from 'react'
import { useStudentData } from '@/hooks/use-student-data'
import { AppShell } from '@/components/framer-agent/app-shell'
import { KnowledgeGraph } from '@/components/framer-agent/knowledge-graph'
import { Network, AlertCircle } from 'lucide-react'

export default function KnowledgeGraphPage() {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const { ctx, loading, error, retry } = useStudentData()

  if (!mounted) return <div className="min-h-screen bg-background" />

  return (
    <AppShell>
      <div className="flex flex-col h-full">
        {/* Header */}
        <header className="flex items-center gap-3 px-6 py-4 border-b border-border bg-white shrink-0">
          <div className="w-8 h-8 rounded-xl bg-primary/8 flex items-center justify-center">
            <Network size={16} className="text-primary" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-foreground">Knowledge Graph</h1>
            <p className="text-xs text-muted-foreground">
              {ctx?.courses?.length ?? 0} courses &middot; {ctx?.courses?.reduce((s, c) => s + (c.totalTopics ?? 0), 0) ?? 0} topics
            </p>
          </div>
        </header>

        {loading && (
          <div className="flex-1 flex items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-2 border-primary/20 border-t-primary rounded-full animate-spin" />
              <p className="text-sm text-muted-foreground">Building knowledge graph...</p>
            </div>
          </div>
        )}

        {error && !loading && (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 p-8 text-center">
            <AlertCircle className="text-destructive w-8 h-8" />
            <p className="text-muted-foreground text-sm max-w-sm">{error}</p>
            <button
              onClick={retry}
              className="text-sm text-primary-foreground bg-primary hover:bg-primary/90 px-5 py-2.5 rounded-lg transition-colors"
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
