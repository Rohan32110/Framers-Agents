'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import {
  ArrowUp, ArrowDownIcon, History, Plus, Trash2,
  CalendarClock, ClipboardList, GraduationCap, BookOpen,
} from 'lucide-react'
import { BrandLogo } from '@/components/brand-logo'
import { AgentMarkdown } from '@/components/framer-agent/agent-markdown'
import { useTypewriter } from '@/hooks/use-typewriter'
import { useStickToBottom } from '@/hooks/use-stick-to-bottom'
import {
  listSessions, loadSession, saveSession, deleteSession, newSessionId,
  type StoredMessage,
} from '@/lib/chat-history'
import type { StudentContext } from '@/lib/framedit-api'
import { firstNameOf } from '@/lib/utils'
import { StudyPlanBlock } from '@/components/framer-agent/study-plan-block'
import { QuizCard } from '@/components/framer-agent/quiz-card'
import { AssignmentChecklist } from '@/components/framer-agent/assignment-checklist'
import { FeedbackButtons } from '@/components/framer-agent/feedback-buttons'
import { TopicPicker } from '@/components/framer-agent/topic-picker'
import type { StudyBlock } from '@/components/framer-agent/study-plan-block'
import type { QuizQuestion } from '@/components/framer-agent/quiz-card'
import type { ChecklistTask } from '@/components/framer-agent/assignment-checklist'

// ── Types ─────────────────────────────────────────────────────────────────────

type StructuredBlock =
  | { type: 'study_plan'; blocks: StudyBlock[] }
  | { type: 'quiz'; questions: QuizQuestion[] }
  | { type: 'checklist'; title: string; due: string; tasks: ChecklistTask[] }

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
  structured?: StructuredBlock
  showFeedback?: boolean
}

interface AgentChatProps {
  initialContext: StudentContext | null
  loading?: boolean
  initialPrompt?: string
  studyHours?: number
  preferredStartTime?: string
  examOverrides?: Array<{ courseCode: string; date: string }>
  preferredModel?: string | null
  /** Framedit access token — passed to plan cards for calendar push + status. */
  accessToken?: string | null
}

// ── Quick actions ─────────────────────────────────────────────────────────────

type QuickAction = {
  label: string
  prompt?: string
  flow?: 'quiz' | 'explain'
}

const QUICK_ACTIONS: QuickAction[] = [
  { label: "Today's plan", prompt: "Give me a detailed study plan for today with specific time blocks, course names, and exact topics. Output as structured JSON." },
  { label: 'Upcoming exams', prompt: "What exams do I have coming up and what topics should I focus on for each?" },
  { label: 'Quiz me', flow: 'quiz' },
  { label: 'My progress', prompt: "Give me an honest assessment of how I am doing across all courses. Be specific with numbers and percentages." },
  { label: 'Explain a topic', flow: 'explain' },
  { label: "I'm falling behind", prompt: "I'm falling behind. Analyse my data and build a realistic catch-up plan with specific daily targets." },
]

// ── Parse structured blocks from AI response ──────────────────────────────────

/**
 * Find the first balanced JSON object containing `"type"` and return its
 * [start, end) span. Brace-balanced so it works even when the model forgets to
 * close a ```json fence or writes prose right after the object.
 */
function findStructuredSpan(content: string): { start: number; end: number } | null {
  const marker = content.indexOf('"type"')
  if (marker === -1) return null
  const start = content.lastIndexOf('{', marker)
  if (start === -1) return null
  let depth = 0
  let inStr = false
  let escaped = false
  for (let i = start; i < content.length; i++) {
    const ch = content[i]
    if (inStr) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inStr = false
      continue
    }
    if (ch === '"') inStr = true
    else if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) return { start, end: i + 1 }
    }
  }
  return null
}

function parseStructured(content: string): StructuredBlock | undefined {
  const span = findStructuredSpan(content)
  if (!span) return undefined
  try {
    const parsed = JSON.parse(content.slice(span.start, span.end))
    if (parsed.type === 'study_plan' && Array.isArray(parsed.blocks)) return parsed
    if (parsed.type === 'quiz' && Array.isArray(parsed.questions)) return parsed
    if (parsed.type === 'checklist' && Array.isArray(parsed.tasks)) return parsed
  } catch { /* ignore */ }
  return undefined
}

// Remove the JSON object (and any wrapping ```json fence) from displayed text,
// leaving only the human-readable prose around it.
function stripStructured(content: string): string {
  const span = findStructuredSpan(content)
  if (!span) return content.trim()
  // Expand the cut to swallow an opening ```json fence and a trailing ``` if present.
  let from = span.start
  let to = span.end
  const before = content.slice(0, from)
  const fenceMatch = before.match(/```(?:json)?\s*$/)
  if (fenceMatch) from -= fenceMatch[0].length
  const after = content.slice(to)
  const closeMatch = after.match(/^\s*```/)
  if (closeMatch) to += closeMatch[0].length
  return (content.slice(0, from) + content.slice(to)).replace(/\n{3,}/g, '\n\n').trim()
}

// ── Typing indicator ──────────────────────────────────────────────────────────

/**
 * Progress lines shown while waiting for the agent. They describe the stages a
 * request genuinely goes through (read the question → gather context → write the
 * answer), so the wait reads as work rather than a stall.
 */
const THINKING_STAGES = [
  'Framer is analysing your request...',
  'Getting the necessary information...',
  'Composing your answer...',
]

/** Hold on the last line rather than looping — a loop would imply a restart. */
const STAGE_HOLD_MS = 4500

function TypingIndicator() {
  const [stage, setStage] = useState(0)

  useEffect(() => {
    if (stage >= THINKING_STAGES.length - 1) return
    const id = setTimeout(() => setStage((s) => s + 1), STAGE_HOLD_MS)
    return () => clearTimeout(id)
  }, [stage])

  // Deliberately slower than the reply typewriter — this is a status line, not
  // content, so it should feel calm rather than race the eye.
  const shown = useTypewriter(THINKING_STAGES[stage], true, 26)

  return (
    <div className="flex items-center gap-3 px-1 py-2">
      <span className="w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 bg-card">
        <BrandLogo size={16} />
      </span>
      <span
        aria-live="polite"
        className="text-sm"
        style={{ color: 'var(--muted-foreground)' }}
      >
        {shown}
        <span className="thinking-caret" aria-hidden="true">▍</span>
      </span>
    </div>
  )
}

// ── Topic picker flow ─────────────────────────────────────────────────────────

function TopicPickerFlow({
  ctx,
  onSelect,
}: {
  ctx: StudentContext
  onSelect: (prompt: string) => void
}) {
  return (
    <div className="px-1">
      <p className="text-xs mb-3" style={{ color: 'var(--muted-foreground)' }}>Pick a course and topic to explain:</p>
      <TopicPicker
        courses={ctx.courses ?? []}
        onSelect={(course, topic) =>
          onSelect(`Explain the topic "${topic}" from ${course}. Check my progress data first and explain at the right level.`)
        }
      />
    </div>
  )
}

// ── Quiz picker flow ──────────────────────────────────────────────────────────

function QuizPickerFlow({
  ctx,
  onSelect,
}: {
  ctx: StudentContext
  onSelect: (prompt: string) => void
}) {
  return (
    <div className="px-1">
      <p className="text-muted-foreground text-xs mb-3">Pick a course to be quizzed on:</p>
      <div className="flex flex-col gap-2">
        {(ctx.courses ?? []).map((c) => (
          <button
            key={c.id}
            onClick={() =>
              onSelect(
                `Quiz me on ${c.name} (${c.code}). Generate 5 questions from the incomplete topics. Output as structured JSON: {"type":"quiz","questions":[{"q":"...","a":"...","topic":"..."}]}`
              )
            }
            className="flex items-center justify-between px-4 py-3 rounded-xl text-left transition-all"
            style={{ background: 'var(--card)', border: '1px solid var(--border)' }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)' }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)' }}
          >
            <div>
              <p className="text-sm font-medium" style={{ color: 'var(--foreground)' }}>{c.name}</p>
              <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>{c.code}</p>
            </div>
            <span className="text-xs font-semibold" style={{ color: 'var(--accent-sky)' }}>
              {c.progressPercent ?? 0}% done
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ── Rendered message ──────────────────────────────────────────────────────────

function AssistantMessage({
  message,
  onFeedback,
  accessToken,
  animate = false,
}: {
  message: Message
  onFeedback: (id: string, positive: boolean) => void
  accessToken?: string | null
  /** Type the reply out. Set only on the most recent assistant message. */
  animate?: boolean
}) {
  const fullText = message.structured
    ? stripStructured(message.content)
    : message.content
  const textContent = useTypewriter(fullText, animate)
  const typing = animate && textContent.length < fullText.length

  return (
    <div className="flex gap-3 justify-start">
      <span className="shrink-0 w-7 h-7 rounded-lg border flex items-center justify-center mt-0.5 bg-card">
        <BrandLogo size={16} />
      </span>
      <div className="max-w-[85%] min-w-0 flex flex-col gap-2">
        {textContent && (
          <div className="rounded-lg rounded-bl-sm px-4 py-3 text-sm leading-relaxed overflow-hidden"
            style={{ background: 'var(--card)', border: '1px solid var(--border)', color: 'var(--foreground)' }}>
            <div className="prose-sm max-w-none wrap-break-word">
              {typing && (
                <span className="float-right ml-0.5 inline-block h-3.5 w-px animate-blink bg-foreground" />
              )}
              <AgentMarkdown>{textContent}</AgentMarkdown>
            </div>
          </div>
        )}

        {/* Render structured blocks */}
        {message.structured?.type === 'study_plan' && (
          <StudyPlanBlock
            blocks={message.structured.blocks}
            storageKey={`study-plan-msg-${message.id}`}
            accessToken={accessToken}
          />
        )}
        {message.structured?.type === 'quiz' && (
          <QuizCard questions={message.structured.questions} />
        )}
        {message.structured?.type === 'checklist' && (
          <AssignmentChecklist
            title={message.structured.title}
            due={message.structured.due}
            tasks={message.structured.tasks}
          />
        )}

        {/* Feedback buttons on explanation messages */}
        {message.showFeedback && (
          <FeedbackButtons messageId={message.id} onFeedback={onFeedback} />
        )}
      </div>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

// ── Empty state ───────────────────────────────────────────────────────────────

/** The four suggestions offered before the first message. */
const EMPTY_STATE_ACTIONS: QuickAction[] = [
  QUICK_ACTIONS[0], // Today's plan
  QUICK_ACTIONS[1], // Upcoming exams
  QUICK_ACTIONS[2], // Quiz me
  QUICK_ACTIONS[4], // Explain a topic
]

const EMPTY_STATE_ICONS = [CalendarClock, ClipboardList, GraduationCap, BookOpen]

function EmptyState({
  firstName,
  onPick,
}: {
  firstName: string
  onPick: (action: QuickAction) => void
}) {
  return (
    <div className="flex min-h-[55vh] flex-col items-center justify-center px-4 text-center">
      <div className="flex items-center gap-3">
        <BrandLogo size={34} priority />
        <span className="text-3xl font-semibold tracking-tight text-foreground">Framer</span>
      </div>

      <p className="mt-4 text-lg text-muted-foreground">
        What&apos;s the plan today, {firstName}?
      </p>

      <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
        {EMPTY_STATE_ACTIONS.map((action, i) => {
          const Icon = EMPTY_STATE_ICONS[i]
          return (
            <button
              key={action.label}
              onClick={() => onPick(action)}
              className="flex items-center gap-2 rounded-xl border bg-card px-3.5 py-2.5 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary"
            >
              <Icon size={15} className="shrink-0 text-muted-foreground" />
              {action.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function makeWelcome(ctx: StudentContext | null): Message {
  const firstName = firstNameOf(ctx?.student, 'there')
  return {
    id: 'welcome',
    role: 'assistant',
    content: `Hey ${firstName}! I know your courses, upcoming exams, and syllabus progress. What do you want to work on today?`,
    timestamp: new Date(),
  }
}

// Convert stored (string-date) messages back into runtime Messages.
function hydrate(stored: StoredMessage[]): Message[] {
  return stored.map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    timestamp: new Date(m.timestamp),
    structured: m.structured as Message['structured'],
    showFeedback: m.showFeedback,
  }))
}

function dehydrate(messages: Message[]): StoredMessage[] {
  return messages.map((m) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    timestamp: m.timestamp.toISOString(),
    structured: m.structured,
    showFeedback: m.showFeedback,
  }))
}

export function AgentChat({ initialContext, loading = false, initialPrompt, studyHours, preferredStartTime, examOverrides, preferredModel, accessToken }: AgentChatProps) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [welcomed, setWelcomed] = useState(false)
  const [activeFlow, setActiveFlow] = useState<'quiz' | 'explain' | null>(null)
  const [initialPromptSent, setInitialPromptSent] = useState(false)
  // Multi-session history (ChatGPT-style). `sessionId` is the active conversation.
  const [sessionId, setSessionId] = useState<string>('')
  const [sessions, setSessions] = useState<ReturnType<typeof listSessions>>([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const { ref: scrollRef, pinned, scrollToBottom } = useStickToBottom<HTMLDivElement>()
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Nothing has been said yet: only the synthetic welcome message is present,
  // no reply is in flight and no multi-step flow is open.
  const isEmpty =
    !isLoading &&
    !activeFlow &&
    messages.every((m) => m.id === 'welcome')

  const refreshSessions = useCallback(() => setSessions(listSessions()), [])

  // First mount: open the most recent session if any, else start a new one.
  useEffect(() => {
    if (initialContext && !welcomed) {
      const all = listSessions()
      setSessions(all)
      const welcome = makeWelcome(initialContext)
      if (all.length > 0) {
        const latest = loadSession(all[0].id)
        setSessionId(all[0].id)
        setMessages(latest ? [welcome, ...hydrate(latest.messages)] : [welcome])
      } else {
        setSessionId(newSessionId())
        setMessages([welcome])
      }
      setWelcomed(true)
    }
  }, [initialContext, welcomed])

  // Persist the active session on every change.
  useEffect(() => {
    if (!welcomed || !sessionId) return
    const hasRealContent = messages.some((m) => m.id !== 'welcome')
    if (!hasRealContent) return
    saveSession(sessionId, dehydrate(messages))
    refreshSessions()
  }, [messages, welcomed, sessionId, refreshSessions])

  // Jump to the newest message only when the user hasn't scrolled away.
  useEffect(() => {
    if (pinned) scrollToBottom('smooth')
  }, [messages.length, isLoading, activeFlow, pinned, scrollToBottom])

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim()
      if (!trimmed || isLoading) return
      setActiveFlow(null)

      const userMsg: Message = {
        id: crypto.randomUUID(),
        role: 'user',
        content: trimmed,
        timestamp: new Date(),
      }

      setMessages((prev) => [...prev, userMsg])
      setInput('')
      if (textareaRef.current) textareaRef.current.style.height = 'auto'
      setIsLoading(true)
      // Tell the Agent Activity card (in the sidebar) to show a live "working"
      // state immediately, instead of looking idle until the next 6s poll.
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('framer:agent-working', { detail: { working: true } }))
      }

      try {
        const res = await fetch('/api/agent/chat', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            // Without this the server can't identify the user, so the agent's
            // write-tools (memory, progress, calendar) stay disabled and nothing
            // logs to the Agent Actions feed. This is what makes the agent "act".
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify({
            message: trimmed,
            studentContext: initialContext,
            conversationHistory: messages.slice(-10).map((m) => ({
              role: m.role,
              content: m.content,
            })),
            studyHours: studyHours ?? null,
            preferredStartTime: preferredStartTime ?? null,
            examOverrides: examOverrides ?? [],
            preferredModel: preferredModel ?? null,
          }),
        })

        const data = await res.json()
        if (!res.ok) throw new Error(data.detail || data.error || `API error ${res.status}`)

        const rawContent: string = data.response ?? data.reply ?? data.content ?? 'No response.'

        // Classify the REQUEST, not the reply. The model occasionally answers an
        // "explain X" prompt with quiz JSON; rendering that as a card swallows the
        // explanation entirely, so an explanation request never gets a card.
        const q = trimmed.toLowerCase()
        const isExplanation =
          q.includes('explain') ||
          q.includes('what is') ||
          q.includes('what are') ||
          q.includes('how does') ||
          q.includes('why does') ||
          q.includes('summarise') ||
          q.includes('summarize')
        const askedForQuiz = q.includes('quiz') || q.includes('test me') || q.includes('practice question')

        const parsedStructured = parseStructured(rawContent)
        const structured =
          parsedStructured?.type === 'quiz' && isExplanation && !askedForQuiz
            ? undefined
            : parsedStructured

        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: rawContent,
            timestamp: new Date(),
            structured,
            showFeedback: isExplanation && !structured,
          },
        ])
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unknown error'
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: `Something went wrong: ${msg}`,
            timestamp: new Date(),
          },
        ])
      } finally {
        setIsLoading(false)
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('framer:agent-working', { detail: { working: false } }))
        }
      }
    },
    [messages, isLoading, initialContext, studyHours, preferredStartTime, examOverrides, preferredModel, accessToken]
  )

  // Auto-send initialPrompt (e.g. from the topic picker on the progress page).
  // Declared after sendMessage so it isn't referenced before initialization.
  //
  // The prompt arrives as a `?prompt=` query param, which survives a reload — and
  // `initialPromptSent` is component state that resets on mount, so without
  // clearing the URL every refresh re-sent the same message and regenerated the
  // answer. Strip the param as soon as it is consumed so a reload has nothing
  // left to replay.
  useEffect(() => {
    if (initialPrompt && welcomed && !initialPromptSent && !isLoading) {
      setInitialPromptSent(true)

      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href)
        if (url.searchParams.has('prompt')) {
          url.searchParams.delete('prompt')
          window.history.replaceState({}, '', url.pathname + url.search + url.hash)
        }
      }

      sendMessage(initialPrompt)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt, welcomed, initialPromptSent])

  function handleFeedback(messageId: string, positive: boolean) {
    if (!positive) {
      // sendMessage adds the user bubble itself — don't append it twice.
      sendMessage("That explanation didn't click for me. Can you try explaining it differently, maybe with an analogy or example?")
    }
    // Suppress unused var warning
    void messageId
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(input)
    }
  }

  function startNewChat() {
    setSessionId(newSessionId())
    setMessages([makeWelcome(initialContext)])
    setActiveFlow(null)
    setHistoryOpen(false)
    setInput('')
  }

  function openSession(id: string) {
    const session = loadSession(id)
    setSessionId(id)
    setMessages(session ? [makeWelcome(initialContext), ...hydrate(session.messages)] : [makeWelcome(initialContext)])
    setActiveFlow(null)
    setHistoryOpen(false)
  }

  function removeSession(id: string, e: React.MouseEvent) {
    e.stopPropagation()
    deleteSession(id)
    refreshSessions()
    // If we deleted the active session, start fresh.
    if (id === sessionId) startNewChat()
  }

  if (loading) {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-3">
        <span className="w-8 h-8 rounded-lg border flex items-center justify-center bg-card">
          <BrandLogo size={18} className="animate-pulse-slow" />
        </span>
        <p className="text-sm" style={{ color: 'var(--muted-foreground)' }}>Loading your data...</p>
      </div>
    )
  }

  return (
    <div className="relative flex flex-col h-full" style={{ background: 'var(--background)' }}>
      {/* History / New — top-right, borderless */}
      <div className="relative z-30 shrink-0 flex items-center justify-end gap-1 px-4 pt-3">
        <button
          onClick={() => setHistoryOpen((v) => !v)}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <History size={14} />
          History
          {sessions.length > 0 && (
            <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
              {sessions.length}
            </span>
          )}
        </button>
        <button
          onClick={startNewChat}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <Plus size={14} />
          New
        </button>

        {/* History dropdown */}
        {historyOpen && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setHistoryOpen(false)} />
            <div className="absolute right-4 top-full mt-1 z-20 w-72 max-h-80 overflow-y-auto rounded-xl py-1.5 shadow-xl"
              style={{ background: 'var(--card)', border: '1px solid var(--border)' }}>
              {sessions.length === 0 ? (
                <p className="px-3 py-4 text-xs text-center" style={{ color: 'var(--muted-foreground)' }}>
                  No past chats yet.
                </p>
              ) : (
                sessions.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => openSession(s.id)}
                    className="group w-full flex items-center gap-2 px-3 py-2 text-left transition-colors"
                    style={{ background: s.id === sessionId ? 'var(--muted)' : 'transparent' }}
                    onMouseEnter={(e) => { if (s.id !== sessionId) (e.currentTarget as HTMLElement).style.background = 'var(--card)' }}
                    onMouseLeave={(e) => { if (s.id !== sessionId) (e.currentTarget as HTMLElement).style.background = 'transparent' }}
                  >
                    <History size={12} className="shrink-0" style={{ color: 'var(--muted-foreground)' }} />
                    <span className="flex-1 min-w-0 truncate text-xs" style={{ color: 'var(--foreground)' }}>
                      {s.title}
                    </span>
                    <span
                      onClick={(e) => removeSession(s.id, e)}
                      className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-muted-foreground/10"
                      title="Delete chat"
                    >
                      <Trash2 size={12} style={{ color: 'var(--accent-sky)' }} />
                    </span>
                  </button>
                ))
              )}
            </div>
          </>
        )}
      </div>

      {/* Messages scroll area */}
      <div ref={scrollRef} className="relative flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-5">
        {/* Empty state — shown until the first real exchange. The welcome
            message still exists in `messages` (session logic depends on it),
            so suppress the list while this is up rather than duplicating both. */}
        {isEmpty ? (
          <EmptyState
            firstName={firstNameOf(initialContext?.student, 'there')}
            onPick={(action) => {
              if (action.flow) setActiveFlow(action.flow)
              else if (action.prompt) sendMessage(action.prompt)
            }}
          />
        ) : (
          messages.map((msg, i) =>
          msg.role === 'user' ? (
            <div key={msg.id} className="flex gap-3 justify-end">
              <div className="max-w-[80%] rounded-lg rounded-br-sm px-4 py-3 text-sm leading-relaxed bg-sky-accent text-white">
                <p>{msg.content}</p>
              </div>
            </div>
          ) : (
            <AssistantMessage
              key={msg.id}
              message={msg}
              onFeedback={handleFeedback}
              accessToken={accessToken}
              animate={i === messages.length - 1}
            />
          )
          )
        )}

        {/* Multi-step flows */}
        {activeFlow === 'explain' && initialContext && (
          <TopicPickerFlow
            ctx={initialContext}
            onSelect={(prompt) => { setActiveFlow(null); sendMessage(prompt) }}
          />
        )}
        {activeFlow === 'quiz' && initialContext && (
          <QuizPickerFlow
            ctx={initialContext}
            onSelect={(prompt) => { setActiveFlow(null); sendMessage(prompt) }}
          />
        )}

        {isLoading && <TypingIndicator />}

        </div>
      </div>

      {/* Jump back to the newest message once auto-scroll has been released. */}
      {!pinned && (
        <button
          type="button"
          onClick={() => scrollToBottom('smooth')}
          aria-label="Jump to latest message"
          className="absolute bottom-32 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-medium text-foreground shadow-md transition-opacity hover:opacity-90"
        >
          <ArrowDownIcon className="size-3.5" />
          Latest
        </button>
      )}

      {/* Quick actions — hidden on the empty state, which offers its own. */}
      {!isEmpty && (
        <div className="mx-auto w-full max-w-5xl shrink-0 px-4 pt-2">
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 pt-1">
            {QUICK_ACTIONS.map((action) => (
              <button
                key={action.label}
                onClick={() => {
                  if (action.flow) setActiveFlow(action.flow)
                  else if (action.prompt) sendMessage(action.prompt)
                }}
                disabled={isLoading}
                className="shrink-0 whitespace-nowrap rounded-full border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-40"
              >
                {action.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Composer — centred column, not full-bleed */}
      <div className="mx-auto w-full max-w-5xl shrink-0 px-4 pt-3 pb-4">
        <div className="flex items-end gap-2 rounded-2xl border bg-card px-3.5 py-2.5 transition-colors focus-within:border-sky-accent">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value)
              e.target.style.height = 'auto'
              e.target.style.height = Math.min(e.target.scrollHeight, 128) + 'px'
            }}
            onKeyDown={handleKeyDown}
            placeholder="How can I help you today?"
            rows={1}
            disabled={isLoading}
            className="bare-field max-h-32 min-w-0 flex-1 resize-none py-1 text-sm leading-relaxed text-foreground disabled:opacity-50"
          />
          <button
            onClick={() => sendMessage(input)}
            disabled={!input.trim() || isLoading}
            className="mb-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-sky-accent transition-opacity hover:opacity-90 disabled:opacity-30"
            aria-label="Send message"
          >
            <ArrowUp className="size-4 text-white" />
          </button>
        </div>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          Framer can make mistakes — double-check important details against your official records.
        </p>
      </div>
    </div>
  )
}
