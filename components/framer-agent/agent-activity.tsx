'use client'

import { useEffect, useRef, useState } from 'react'
import { useStudentData } from '@/hooks/use-student-data'

/**
 * Agent activity card — sits beside the page hero on every page (except the
 * knowledge map). Polls /api/agent/activity (backed by framer_automation_log)
 * and shows, live, the real steps the agent has taken. The most recent step is
 * rendered with a typewriter effect to make the agent feel present and working.
 */

interface ActivityItem {
  id: number | string
  label: string
  kind: string
  status: string
  at: string
}

/**
 * Each page passes a context so the card is relevant to where you are, instead
 * of showing the identical feed everywhere. `kinds` filters which action types
 * surface; `title`/`empty` tailor the copy.
 */
export type ActivityContext = 'home' | 'chat' | 'progress' | 'notifications' | 'workflows'

const CONTEXT_CONFIG: Record<ActivityContext, { title: string; empty: string; kinds: string[] | null }> = {
  // Home: the full picture of everything the agent has done.
  home: { title: 'Agent activity', empty: 'Standing by — I’ll act when something needs attention.', kinds: null },
  // Chat: the agent's full trace — reading, planning, and acting.
  chat: { title: 'Agent actions', empty: 'Ask me to plan, quiz, or mark a topic — I’ll act and log it here.', kinds: ['memory', 'progress', 'exam', 'calendar', 'reminder', 'reading', 'planning'] },
  // Progress: syllabus + memory changes.
  progress: { title: 'Progress updates', empty: 'Tell me what you finished and I’ll mark it here.', kinds: ['progress', 'memory'] },
  // Notifications: proactive nudges + risk checks.
  notifications: { title: 'Watchdog & nudges', empty: 'No nudges yet — I only ping you when it genuinely matters.', kinds: ['reminder', 'watchdog', 'exam'] },
  // Workflows: the automations (calendar/email/sync).
  workflows: { title: 'Automation runs', empty: 'No automation runs yet — enable Calendar or Gmail, then Test run.', kinds: ['calendar', 'email', 'sync'] },
}

const KIND_COLOR: Record<string, string> = {
  memory: 'var(--accent-sky)',
  progress: 'var(--accent-sky)',
  calendar: 'var(--accent-sky)',
  exam: 'var(--accent-sky)',
  reminder: 'var(--accent-sky)',
  watchdog: 'var(--accent-sky)',
  email: 'var(--accent-sky)',
  sync: 'var(--accent-sky)',
  reading: 'var(--accent-sky)',
  planning: 'var(--accent-sky)',
  generic: 'var(--muted-foreground)',
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

/** Typewriter for a single string; restarts when `text` changes. */
function useTypewriter(text: string, speed = 26): string {
  const [out, setOut] = useState('')
  useEffect(() => {
    setOut('')
    if (!text) return
    let i = 0
    const id = setInterval(() => {
      i++
      setOut(text.slice(0, i))
      if (i >= text.length) clearInterval(id)
    }, speed)
    return () => clearInterval(id)
  }, [text, speed])
  return out
}

export function AgentActivity({
  className = '',
  context = 'home',
}: {
  className?: string
  context?: ActivityContext
}) {
  const { accessToken } = useStudentData()
  const [allItems, setAllItems] = useState<ActivityItem[]>([])
  const [loaded, setLoaded] = useState(false)
  // True from the instant a chat message is sent until the response returns —
  // gives immediate "the agent is on it" feedback instead of an idle card.
  const [liveWorking, setLiveWorking] = useState(false)
  const seenTop = useRef<string | null>(null)
  const cfg = CONTEXT_CONFIG[context]
  // Filter to the kinds relevant for this page (null = show everything).
  const items = cfg.kinds ? allItems.filter((it) => cfg.kinds!.includes(it.kind)) : allItems

  // Listen for the chat's working signal (dispatched on send / response).
  useEffect(() => {
    function onWorking(e: Event) {
      const detail = (e as CustomEvent<{ working: boolean }>).detail
      setLiveWorking(!!detail?.working)
    }
    window.addEventListener('framer:agent-working', onWorking)
    return () => window.removeEventListener('framer:agent-working', onWorking)
  }, [])

  useEffect(() => {
    if (!accessToken) return
    let alive = true
    async function poll() {
      try {
        const res = await fetch('/api/agent/activity', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${accessToken}` },
        })
        if (!res.ok) return
        const data = await res.json()
        if (alive && Array.isArray(data.activity)) {
          setAllItems(data.activity)
          setLoaded(true)
        }
      } catch {
        /* ignore transient errors */
      }
    }
    poll()
    // Poll faster while the agent is actively working so new steps surface
    // quickly; relax back to 6s when idle.
    const id = setInterval(poll, liveWorking ? 1500 : 6000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [accessToken, liveWorking])

  const top = items[0]
  // Keep the full tail — the list scrolls, so history is browsable rather than
  // truncated at three.
  const rest = items.slice(1)

  // Typewrite only when the newest item actually changes. We track the target
  // in state (not a ref read during render, which violates React's rules and
  // makes render/effect disagree) so the animation re-runs deterministically.
  const [typeTarget, setTypeTarget] = useState('')
  useEffect(() => {
    if (top && seenTop.current !== String(top.id)) {
      seenTop.current = String(top.id)
      setTypeTarget(top.label)
    }
  }, [top])

  const typed = useTypewriter(typeTarget)
  const topLabel = typeTarget ? typed : top?.label ?? ''
  // "working" = either typing out a new step, OR a chat request is in flight.
  const working = liveWorking || (!!typeTarget && typed.length < typeTarget.length)

  return (
    <div
      className={`agent-activity relative flex min-h-0 min-w-0 flex-col gap-2.5 overflow-hidden rounded-xl px-4 py-3.5 ${className}`}
      style={{
        background: 'var(--card)',
        border: '1px solid var(--border)',
      }}
    >
      {/* Header */}
      <div className="flex shrink-0 items-center gap-2">
        <span className="relative flex h-2 w-2 shrink-0">
          <span
            className="absolute inline-flex h-full w-full rounded-full"
            style={{
              background: working ? 'var(--accent-sky)' : 'var(--accent-sky)',
              animation: working ? 'radar-ping 1.4s ease-out infinite' : 'pulse-slow 2.4s ease-in-out infinite',
            }}
          />
          <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: 'var(--accent-sky)' }} />
        </span>
        <p
          className="text-[10px] font-bold uppercase tracking-[0.16em]"
          style={{ color: 'var(--muted-foreground)' }}
        >
          {working ? 'Agent working' : cfg.title}
        </p>
      </div>

      {/* Live "on it" line — shown the moment a message is sent, before logs land. */}
      {liveWorking && (
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex gap-0.5 shrink-0">
            {[0, 1, 2].map((i) => (
              <span key={i} className="w-1 h-1 rounded-full animate-bounce" style={{ background: 'var(--accent-sky)', animationDelay: `${i * 0.15}s` }} />
            ))}
          </span>
          <p className="text-[12px] font-medium" style={{ color: 'var(--accent-sky)' }}>
            On it — reading your request…
          </p>
        </div>
      )}

      {/* Newest step (typewriter) */}
      {top ? (
        <div className="flex items-start gap-2 min-w-0">
          <span
            className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0"
            style={{ background: KIND_COLOR[top.kind] ?? KIND_COLOR.generic }}
          />
          <p
            className="text-[13px] leading-snug font-medium min-w-0"
            style={{ color: 'var(--foreground)', fontFamily: 'var(--font-mono, ui-monospace, monospace)' }}
          >
            {topLabel}
            {working && (
              <span className="inline-block w-1.5 ml-0.5" style={{ animation: 'blink-dot 1s step-end infinite' }}>
                ▍
              </span>
            )}
            <span className="block text-[10px] font-normal mt-0.5" style={{ color: 'var(--muted-foreground)', fontFamily: 'inherit' }}>
              {relativeTime(top.at)}
              {top.status === 'error' && <span style={{ color: 'var(--accent-sky)' }}> · failed</span>}
            </span>
          </p>
        </div>
      ) : (
        <p className="text-[13px] leading-snug" style={{ color: 'var(--muted-foreground)' }}>
          {loaded ? cfg.empty : 'Loading agent activity…'}
        </p>
      )}

      {/* Recent history — scrolls, so the full trail stays reachable. */}
      {rest.length > 0 && (
        <ul
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pt-1"
          style={{ borderTop: '1px solid var(--border)' }}
        >
          {rest.map((it) => (
            <li key={it.id} className="flex min-w-0 items-center gap-2">
              <span
                className="h-1 w-1 shrink-0 rounded-full"
                style={{ background: KIND_COLOR[it.kind] ?? KIND_COLOR.generic, opacity: 0.7 }}
              />
              <span className="truncate text-[11px]" style={{ color: 'var(--muted-foreground)' }}>
                {it.label}
              </span>
              <span className="ml-auto shrink-0 text-[10px]" style={{ color: 'var(--muted-foreground)' }}>
                {relativeTime(it.at)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
