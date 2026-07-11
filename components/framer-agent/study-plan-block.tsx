'use client'

import { useEffect, useState } from 'react'
import { SkipForward, Plus, Check, AlertTriangle, CalendarPlus } from 'lucide-react'

export interface StudyBlock {
  time: string
  course: string
  topic: string
  reason: string
}

interface StudyPlanBlockProps {
  blocks: StudyBlock[]
  storageKey?: string
  /** Framedit Supabase access token — required to persist status / push calendar. */
  accessToken?: string | null
}

type BlockState = 'done' | 'skipped' | 'too_hard' | null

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

/** Asia/Dhaka YYYY-MM-DD for today. */
function todayDhaka(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
}

/**
 * Parse a "9:00 AM - 10:30 AM" time string into today's ISO start/end with the
 * Dhaka offset. Returns null if it can't be parsed.
 */
function parseTimeRangeToISO(time: string): { startISO: string; endISO: string } | null {
  const m = time.match(/(\d{1,2}):(\d{2})\s*(AM|PM)\s*[-–]\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i)
  if (!m) return null
  const to24 = (h: number, ap: string) => {
    const up = ap.toUpperCase()
    if (up === 'PM' && h !== 12) return h + 12
    if (up === 'AM' && h === 12) return 0
    return h
  }
  const date = todayDhaka()
  const sh = to24(parseInt(m[1], 10), m[3])
  const eh = to24(parseInt(m[4], 10), m[6])
  const startISO = `${date}T${String(sh).padStart(2, '0')}:${m[2]}:00+06:00`
  const endISO = `${date}T${String(eh).padStart(2, '0')}:${m[5]}:00+06:00`
  return { startISO, endISO }
}

export function StudyPlanBlock({ blocks, accessToken }: StudyPlanBlockProps) {
  const [states, setStates] = useState<Record<number, BlockState>>({})
  const [extended, setExtended] = useState<Record<number, number>>({})
  const [busy, setBusy] = useState<Record<number, boolean>>({})
  const [calendarMsg, setCalendarMsg] = useState<string | null>(null)
  const [pushing, setPushing] = useState(false)

  // Restore any statuses already recorded for today's blocks.
  useEffect(() => {
    if (!accessToken) return
    fetch(`/api/agent/block-status?date=${todayDhaka()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.statuses) return
        const next: Record<number, BlockState> = {}
        blocks.forEach((b, i) => {
          const key = blockKey(b)
          const found = data.statuses.find((s: { blockKey: string; status: string }) => s.blockKey === key)
          if (found) next[i] = found.status as BlockState
        })
        setStates(next)
      })
      .catch(() => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken])

  function blockKey(b: StudyBlock): string {
    return `${b.course}-${b.time}`.replace(/\s+/g, '')
  }

  async function setStatus(i: number, status: Exclude<BlockState, null>) {
    const b = blocks[i]
    setStates((prev) => ({ ...prev, [i]: prev[i] === status ? null : status }))
    if (!accessToken) return
    setBusy((prev) => ({ ...prev, [i]: true }))
    try {
      await fetch('/api/agent/block-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          blockDate: todayDhaka(),
          blockKey: blockKey(b),
          courseCode: b.course,
          courseName: b.course,
          topic: b.topic,
          status,
        }),
      })
    } catch {
      /* non-fatal — local state already reflects the choice */
    } finally {
      setBusy((prev) => ({ ...prev, [i]: false }))
    }
  }

  function extend(i: number) {
    setExtended((prev) => ({ ...prev, [i]: (prev[i] ?? 0) + 15 }))
  }

  // Only blocks that parse to a valid time today can be pushed.
  const todayPushable = blocks
    .map((b, i) => ({ b, i, iso: parseTimeRangeToISO(b.time) }))
    .filter((x) => x.iso && states[x.i] !== 'skipped')

  async function addToCalendar() {
    if (!accessToken || todayPushable.length === 0) return
    setPushing(true)
    setCalendarMsg(null)
    try {
      const events = todayPushable.map(({ b, iso }) => ({
        summary: `Study: ${b.course}`,
        description: `${b.topic}\n\n${b.reason}`,
        startTime: iso!.startISO,
        endTime: iso!.endISO,
        colorId: '9',
      }))
      const res = await fetch('/api/agent/calendar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ events }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setCalendarMsg(data.detail || data.error || 'Could not add to calendar.')
      } else {
        setCalendarMsg(`Added ${data.created ?? events.length} block${(data.created ?? events.length) === 1 ? '' : 's'} to your calendar ✓`)
      }
    } catch {
      setCalendarMsg('Could not reach the calendar service.')
    } finally {
      setPushing(false)
    }
  }

  const totalActive = blocks.filter((_, i) => states[i] !== 'skipped').length

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
          {totalActive} block{totalActive !== 1 ? 's' : ''} in your plan today
        </p>
        {/* Add to Calendar — only today's blocks; disabled with hint otherwise. */}
        <button
          onClick={addToCalendar}
          disabled={pushing || todayPushable.length === 0}
          title={todayPushable.length === 0 ? 'These blocks are for another day — use the Integrations page to schedule ahead.' : 'Add today’s blocks to your Google Calendar'}
          className="flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg transition-all disabled:opacity-40"
          style={{ background: 'rgba(124,92,252,0.1)', border: '1px solid rgba(124,92,252,0.25)', color: '#A78BFA' }}
        >
          <CalendarPlus size={12} />
          {pushing ? 'Adding…' : 'Add to Calendar'}
        </button>
      </div>

      {calendarMsg && (
        <p className="text-[11px]" style={{ color: calendarMsg.includes('✓') ? '#34D399' : '#F87171' }}>
          {calendarMsg}
        </p>
      )}

      {blocks.map((block, i) => {
        const state = states[i] ?? null
        if (state === 'skipped') {
          return (
            <div key={i} className="rounded-lg px-4 py-2.5 flex items-center justify-between gap-3"
              style={{ background: 'var(--bg-card)', border: '1px dashed var(--border-mid)', opacity: 0.6 }}>
              <span className="text-xs line-through" style={{ color: 'var(--text-muted)' }}>
                {block.course} — will reschedule to tomorrow
              </span>
              <button onClick={() => setStatus(i, 'skipped')} className="text-[11px] underline" style={{ color: 'var(--text-muted)' }}>
                undo
              </button>
            </div>
          )
        }
        const extraMins = extended[i] ?? 0
        const isDone = state === 'done'
        const isHard = state === 'too_hard'

        return (
          <div key={i} className="rounded-lg p-4 transition-all"
            style={{
              background: 'var(--bg-card)',
              border: `1px solid ${isDone ? 'rgba(52,211,153,0.3)' : isHard ? 'rgba(251,191,36,0.3)' : 'rgba(124,92,252,0.15)'}`,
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
                <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)', textDecoration: isDone ? 'line-through' : 'none' }}>{block.course}</p>
                <p className="text-xs mt-0.5 line-clamp-2" style={{ color: 'var(--text-secondary)' }}>{block.topic}</p>
                {block.reason && (
                  <p className="text-[11px] mt-1 italic" style={{ color: 'rgba(167,139,250,0.7)' }}>{block.reason}</p>
                )}
                {isHard && (
                  <p className="text-[11px] mt-1" style={{ color: '#FBBF24' }}>Flagged tough — more time tomorrow.</p>
                )}
                {isDone && (
                  <p className="text-[11px] mt-1" style={{ color: '#34D399' }}>Completed ✓</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 mt-3">
              <button onClick={() => setStatus(i, 'done')} disabled={busy[i]}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-all hover:opacity-90 disabled:opacity-50"
                style={{ background: isDone ? 'rgba(52,211,153,0.18)' : 'rgba(52,211,153,0.08)', border: '1px solid rgba(52,211,153,0.3)', color: '#34D399' }}>
                <Check size={11} /> Done
              </button>
              <button onClick={() => setStatus(i, 'skipped')} disabled={busy[i]}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-all hover:opacity-90 disabled:opacity-50"
                style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-secondary)' }}>
                <SkipForward size={11} /> Skip
              </button>
              <button onClick={() => setStatus(i, 'too_hard')} disabled={busy[i]}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-all hover:opacity-90 disabled:opacity-50"
                style={{ background: isHard ? 'rgba(251,191,36,0.18)' : 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.3)', color: '#FBBF24' }}>
                <AlertTriangle size={11} /> Too hard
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
