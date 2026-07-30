'use client'

import { useState, useEffect } from 'react'
import { Check } from 'lucide-react'

export interface ChecklistTask {
  day: number
  date: string
  task: string
}

interface AssignmentChecklistProps {
  title: string
  due: string
  tasks: ChecklistTask[]
}

export function AssignmentChecklist({ title, due, tasks }: AssignmentChecklistProps) {
  const storageKey = `framer-checklist-${title.replace(/\s+/g, '-').toLowerCase()}`
  const [checked, setChecked] = useState<Set<number>>(new Set())

  useEffect(() => {
    const stored = localStorage.getItem(storageKey)
    if (stored) {
      try { setChecked(new Set(JSON.parse(stored))) } catch { /* ignore */ }
    }
  }, [storageKey])

  function toggle(i: number) {
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(i)) next.delete(i)
      else next.add(i)
      localStorage.setItem(storageKey, JSON.stringify([...next]))
      return next
    })
  }

  const done = checked.size
  const total = tasks.length

  return (
    <div className="bg-[#1A1A2E] border border-white/8 rounded-lg p-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-white font-semibold text-sm">{title}</p>
          <p className="text-[#8B8BA0] text-xs mt-0.5">Due {due}</p>
        </div>
        <p className="text-[#8B8BA0] text-xs shrink-0">{done}/{total} done</p>
      </div>

      {/* Progress bar */}
      <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
        <div
          className="h-full bg-sky-accent rounded-full transition-all duration-500"
          style={{ width: total > 0 ? `${(done / total) * 100}%` : '0%' }}
        />
      </div>

      <ul className="flex flex-col gap-2">
        {tasks.map((task, i) => {
          const isDone = checked.has(i)
          return (
            <li key={i} className="flex items-start gap-3">
              <button
                onClick={() => toggle(i)}
                className={`shrink-0 w-5 h-5 rounded-md border flex items-center justify-center transition-colors mt-0.5 ${
                  isDone
                    ? 'bg-sky-accent border-sky-accent'
                    : 'border-white/20 hover:border-sky-accent/50'
                }`}
                aria-label={isDone ? 'Mark incomplete' : 'Mark complete'}
              >
                {isDone && <Check size={11} className="text-white" />}
              </button>
              <div className="flex-1 min-w-0">
                <p className="text-[10px] text-sky-accent/70 uppercase tracking-wide">
                  Day {task.day} · {task.date}
                </p>
                <p className={`text-sm mt-0.5 ${isDone ? 'text-[#8B8BA0] line-through' : 'text-white'}`}>
                  {task.task}
                </p>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
