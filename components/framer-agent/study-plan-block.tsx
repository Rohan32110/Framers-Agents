'use client'

import { useState, useEffect } from 'react'
import { SkipForward, Plus, BookOpen } from 'lucide-react'

export interface StudyBlock {
  time: string
  course: string
  topic: string
  reason: string
}

interface StudyPlanBlockProps {
  blocks: StudyBlock[]
  storageKey?: string
}

export function StudyPlanBlock({ blocks, storageKey = 'framer-study-plan' }: StudyPlanBlockProps) {
  const [skipped, setSkipped] = useState<Set<number>>(new Set())
  const [extended, setExtended] = useState<Record<number, number>>({})

  useEffect(() => {
    // no topic completion persistence — read-only from Framedit
  }, [storageKey])

  function skip(i: number) {
    setSkipped((prev) => {
      const next = new Set(prev)
      next.has(i) ? next.delete(i) : next.add(i)
      return next
    })
  }

  function extend(i: number) {
    setExtended((prev) => ({ ...prev, [i]: (prev[i] ?? 0) + 15 }))
  }

  const totalActive = blocks.filter((_, i) => !skipped.has(i)).length

  return (
    <div className="flex flex-col gap-3">
      {/* Progress header */}
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-xs">{totalActive} blocks in your plan today</p>
      </div>

      {blocks.map((block, i) => {
        if (skipped.has(i)) return null
        const extraMins = extended[i] ?? 0

        return (
          <div
            key={i}
            className="rounded-2xl border border-border bg-white p-4 transition-all card-shadow"
          >
            <div className="flex items-start gap-3">
              <div className="shrink-0 w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center mt-0.5">
                <BookOpen size={14} className="text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-muted-foreground text-xs mb-0.5">
                  {block.time}{extraMins > 0 ? ` +${extraMins} min` : ''}
                </p>
                <p className="text-sm font-semibold text-foreground">{block.course}</p>
                <p className="text-muted-foreground text-xs mt-0.5 line-clamp-2">{block.topic}</p>
                {block.reason && (
                  <p className="text-primary/60 text-[11px] mt-1 italic">{block.reason}</p>
                )}
              </div>
            </div>

            <div className="flex gap-2 mt-3">
              <button
                onClick={() => skip(i)}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-border text-muted-foreground hover:border-border hover:text-foreground transition-colors bg-muted/40"
              >
                <SkipForward size={11} />
                Skip
              </button>
              <button
                onClick={() => extend(i)}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-border text-muted-foreground hover:border-primary/30 hover:text-primary transition-colors bg-muted/40"
              >
                <Plus size={11} />
                +15 min
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
