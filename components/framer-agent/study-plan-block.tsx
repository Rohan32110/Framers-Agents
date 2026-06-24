'use client'

import { useState } from 'react'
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

// Animated book SVG
function BookSVG() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2 3C2 2.45 2.45 2 3 2H8V14H3C2.45 14 2 13.55 2 13V3Z" fill="rgba(124,92,252,0.15)" stroke="#7C5CFC" strokeWidth="1.2" />
      <path d="M8 2H13C13.55 2 14 2.45 14 3V13C14 13.55 13.55 14 13 14H8V2Z" fill="rgba(124,92,252,0.08)" stroke="#7C5CFC" strokeWidth="1.2" />
      <line x1="8" y1="2" x2="8" y2="14" stroke="#7C5CFC" strokeWidth="1" />
      <line x1="4" y1="5" x2="6.5" y2="5" stroke="#7C5CFC" strokeWidth="1" strokeLinecap="round">
        <animate attributeName="x2" values="4;6.5;6.5" dur="0.8s" fill="freeze" />
      </line>
      <line x1="4" y1="7.5" x2="6.5" y2="7.5" stroke="#7C5CFC" strokeWidth="1" strokeLinecap="round" opacity="0.6">
        <animate attributeName="x2" values="4;6.5;6.5" dur="1s" fill="freeze" />
      </line>
    </svg>
  )
}

export function StudyPlanBlock({ blocks }: StudyPlanBlockProps) {
  const [skipped, setSkipped] = useState<Set<number>>(new Set())
  const [extended, setExtended] = useState<Record<number, number>>({})

  function skip(i: number) {
    setSkipped((prev) => {
      const next = new Set(prev)
      if (next.has(i)) next.delete(i); else next.add(i)
      return next
    })
  }

  function extend(i: number) {
    setExtended((prev) => ({ ...prev, [i]: (prev[i] ?? 0) + 15 }))
  }

  const totalActive = blocks.filter((_, i) => !skipped.has(i)).length

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
        {totalActive} block{totalActive !== 1 ? 's' : ''} in your plan today
      </p>

      {blocks.map((block, i) => {
        if (skipped.has(i)) return null
        const extraMins = extended[i] ?? 0

        return (
          <div key={i} className="rounded-lg p-4 transition-all"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid rgba(124,92,252,0.15)',
              boxShadow: '0 2px 12px rgba(124,92,252,0.08), inset 0 1px 0 rgba(255,255,255,0.05)',
            }}>
            <div className="flex items-start gap-3">
              <div className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center mt-0.5"
                style={{ background: 'rgba(124,92,252,0.12)', border: '1px solid rgba(124,92,252,0.2)' }}>
                <BookSVG />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs mb-0.5 font-medium" style={{ color: 'var(--text-muted)' }}>
                  {block.time}{extraMins > 0 ? ` +${extraMins} min` : ''}
                </p>
                <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>{block.course}</p>
                <p className="text-xs mt-0.5 line-clamp-2" style={{ color: 'var(--text-secondary)' }}>{block.topic}</p>
                {block.reason && (
                  <p className="text-[11px] mt-1 italic" style={{ color: 'rgba(167,139,250,0.7)' }}>{block.reason}</p>
                )}
              </div>
            </div>

            <div className="flex gap-2 mt-3">
              <button onClick={() => skip(i)}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-all hover:opacity-90"
                style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-secondary)' }}>
                <SkipForward size={11} /> Skip
              </button>
              <button onClick={() => extend(i)}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-all hover:opacity-90"
                style={{ background: 'rgba(124,92,252,0.08)', border: '1px solid rgba(124,92,252,0.2)', color: '#A78BFA' }}>
                <Plus size={11} /> +15 min
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
