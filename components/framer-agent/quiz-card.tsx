'use client'

import { useState } from 'react'
import { CheckCircle2, XCircle, MinusCircle, ChevronRight } from 'lucide-react'

export interface QuizQuestion {
  q: string
  a: string
  topic: string
}

interface QuizCardProps {
  questions: QuizQuestion[]
  onComplete?: (results: Array<'got' | 'partial' | 'missed'>, weakTopics: string[]) => void
}

export function QuizCard({ questions, onComplete }: QuizCardProps) {
  const [current, setCurrent] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [results, setResults] = useState<Array<'got' | 'partial' | 'missed'>>([])
  const [finalResults, setFinalResults] = useState<Array<'got' | 'partial' | 'missed'> | null>(null)
  const [done, setDone] = useState(false)

  if (questions.length === 0) return null

  const q = questions[current]
  const total = questions.length

  function rate(result: 'got' | 'partial' | 'missed') {
    const next = [...results, result]
    setResults(next)
    setRevealed(false)

    if (current + 1 >= total) {
      setFinalResults(next)
      setDone(true)
      const weakTopics = questions
        .filter((_, i) => next[i] === 'missed' || next[i] === 'partial')
        .map((q) => q.topic)
      onComplete?.(next, weakTopics)
    } else {
      setCurrent((c) => c + 1)
    }
  }

  if (done) {
    const summary = finalResults ?? results
    const got = summary.filter((r) => r === 'got').length
    const missed = questions.filter((_, i) => summary[i] === 'missed' || summary[i] === 'partial')
    return (
      <div className="bg-white border border-border rounded-2xl p-5 flex flex-col gap-4 card-shadow">
        <p className="text-foreground font-semibold text-sm">Quiz complete — {got}/{total} correct</p>
        {missed.length > 0 && (
          <div>
            <p className="text-muted-foreground text-xs mb-2">Weak areas to review:</p>
            <ul className="flex flex-col gap-1.5">
              {missed.map((q, i) => (
                <li key={i} className="flex items-center gap-2 text-xs text-amber-600">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                  {q.topic}
                </li>
              ))}
            </ul>
          </div>
        )}
        {missed.length === 0 && (
          <p className="text-emerald-600 text-xs">Excellent — no weak areas detected.</p>
        )}
      </div>
    )
  }

  return (
    <div className="bg-white border border-border rounded-2xl p-5 flex flex-col gap-4 card-shadow">
      {/* Progress */}
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-xs">Question {current + 1} of {total}</p>
        <div className="flex gap-1">
          {questions.map((_, i) => (
            <div
              key={i}
              className={`h-1 w-6 rounded-full transition-colors ${
                i < current
                  ? results[i] === 'got'
                    ? 'bg-emerald-500'
                    : results[i] === 'partial'
                    ? 'bg-amber-500'
                    : 'bg-red-500'
                  : i === current
                  ? 'bg-primary'
                  : 'bg-muted'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Topic badge */}
      <p className="text-[11px] text-primary uppercase tracking-wide font-medium">{q.topic}</p>

      {/* Question */}
      <p className="text-foreground text-sm leading-relaxed font-medium">{q.q}</p>

      {!revealed ? (
        <button
          onClick={() => setRevealed(true)}
          className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border border-primary/30 text-primary text-sm hover:bg-primary/10 transition-colors"
        >
          Show answer
          <ChevronRight size={14} />
        </button>
      ) : (
        <>
          <div className="bg-muted/50 border border-border rounded-xl px-4 py-3">
            <p className="text-foreground text-sm leading-relaxed">{q.a}</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => rate('got')}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-400 text-xs hover:bg-emerald-500/20 transition-colors"
            >
              <CheckCircle2 size={13} />
              Got it
            </button>
            <button
              onClick={() => rate('partial')}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-400 text-xs hover:bg-amber-500/20 transition-colors"
            >
              <MinusCircle size={13} />
              Partially
            </button>
            <button
              onClick={() => rate('missed')}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border border-red-500/25 bg-red-500/10 text-red-400 text-xs hover:bg-red-500/20 transition-colors"
            >
              <XCircle size={13} />
              Missed
            </button>
          </div>
        </>
      )}
    </div>
  )
}
