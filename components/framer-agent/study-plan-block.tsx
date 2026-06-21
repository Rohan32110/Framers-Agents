'use client'

import { useState, useEffect } from 'react'
import { Check, SkipForward, Plus, BookOpen } from 'lucide-react'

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
  const [completed, setCompleted] = useState<Set<number>>(new Set())
  const [skipped, setSkipped] = useState<Set<number>>(new Set())
  const [extended, setExtended] = useState<Record<number, number>>({})

  // Persist to localStorage
  useEffect(() => {
    const stored = localStorage.getItem(storageKey + '-completed')
    if (stored) {
      try { setCompleted(new Set(JSON.parse(stored))) } catch { /* ignore */ }
    }
  }, [storageKey])

  function markComplete(i: number) {
    setCompleted((prev) => {
      const next = new Set(prev)
      next.has(i) ? next.delete(i) : next.add(i)
      localStorage.setItem(storageKey + '-completed', JSON.stringify([...next]))
      return next
    })
  }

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

  const doneCount = completed.size
  const totalActive = blocks.filter((_, i) => !skipped.has(i)).length

  return (
    <div className="flex flex-col gap-3">
      {/* Progress header */}
      <div className="flex items-center justify-between">
        <p className="text-[#8B8BA0] text-xs">
          {doneCount}/{totalActive} blocks completed today
        </p>
        <div className="w-32 h-1.5 bg-white/5 rounded-full overflow-hidden">
          <div
            className="h-full bg-[#6C63FF] rounded-full transition-all duration-500"
            style={{ width: totalActive > 0 ? `${(doneCount / totalActive) * 100}%` : '0%' }}
          />
        </div>
      </div>

      {blocks.map((block, i) => {
        if (skipped.has(i)) return null
        const isDone = completed.has(i)
        const extraMins = extended[i] ?? 0

        return (
          <div
            key={i}
            className={`rounded-2xl border p-4 transition-all ${
              isDone
                ? 'border-emerald-500/20 bg-emerald-500/5 opacity-60'
                : 'border-white/8 bg-[#1A1A2E]'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="shrink-0 w-8 h-8 rounded-lg bg-[#6C63FF]/15 flex items-center justify-center mt-0.5">
                <BookOpen size={14} className="text-[#9F99FF]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[#8B8BA0] text-xs mb-0.5">
                  {block.time}{extraMins > 0 ? ` +${extraMins} min` : ''}
                </p>
                <p className={`text-sm font-semibold ${isDone ? 'text-[#8B8BA0] line-through' : 'text-white'}`}>
                  {block.course}
                </p>
                <p className="text-[#8B8BA0] text-xs mt-0.5 line-clamp-2">{block.topic}</p>
                {block.reason && (
                  <p className="text-[#6C63FF]/70 text-[11px] mt-1 italic">{block.reason}</p>
                )}
              </div>
            </div>

            <div className="flex gap-2 mt-3">
              <button
                onClick={() => markComplete(i)}
                className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border transition-colors ${
                  isDone
                    ? 'bg-emerald-500/20 border-emerald-500/30 text-emerald-400'
                    : 'border-white/10 text-[#8B8BA0] hover:border-emerald-500/30 hover:text-emerald-400'
                }`}
              >
                <Check size={11} />
                {isDone ? 'Done' : 'Mark complete'}
              </button>
              {!isDone && (
                <>
                  <button
                    onClick={() => skip(i)}
                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-white/10 text-[#8B8BA0] hover:border-white/20 hover:text-white transition-colors"
                  >
                    <SkipForward size={11} />
                    Skip
                  </button>
                  <button
                    onClick={() => extend(i)}
                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-white/10 text-[#8B8BA0] hover:border-white/20 hover:text-white transition-colors"
                  >
                    <Plus size={11} />
                    +15 min
                  </button>
                </>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
