'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { ArrowUp, Sparkles } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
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

function parseStructured(content: string): StructuredBlock | undefined {
  // Try fenced code block first
  const fenced = content.match(/```json\s*([\s\S]*?)```/)
  const raw = fenced?.[1] ?? content.match(/(\{[\s\S]*"type"[\s\S]*\})/)?.[1]
  if (!raw) return undefined
  try {
    const parsed = JSON.parse(raw)
    if (parsed.type === 'study_plan' && Array.isArray(parsed.blocks)) return parsed
    if (parsed.type === 'quiz' && Array.isArray(parsed.questions)) return parsed
    if (parsed.type === 'checklist' && Array.isArray(parsed.tasks)) return parsed
  } catch { /* ignore */ }
  return undefined
}

// Strip the JSON block from displayed markdown text
function stripStructured(content: string): string {
  return content
    .replace(/```json[\s\S]*?```/g, '')
    .replace(/\{[\s\S]*"type"[\s\S]*\}/g, '')
    .trim()
}

// ── Typing indicator ──────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <div className="flex items-center gap-3 px-1 py-2">
      <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
        style={{ background: 'rgba(124,92,252,0.15)', border: '1px solid rgba(124,92,252,0.25)' }}>
        <Sparkles size={13} style={{ color: '#A78BFA' }} />
      </div>
      <div className="flex gap-1 items-center">
        {[0, 1, 2].map((i) => (
          <span key={i} className="w-1.5 h-1.5 rounded-full animate-bounce"
            style={{ background: '#7C5CFC', animationDelay: `${i * 120}ms`, opacity: 0.7 }} />
        ))}
      </div>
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
      <p className="text-[#8B8BA0] text-xs mb-3">Pick a course and topic to explain:</p>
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
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgba(124,92,252,0.35)' }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--border)' }}
          >
            <div>
              <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>{c.name}</p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{c.code}</p>
            </div>
            <span className="text-xs font-semibold" style={{ color: '#A78BFA' }}>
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
}: {
  message: Message
  onFeedback: (id: string, positive: boolean) => void
}) {
  const textContent = message.structured
    ? stripStructured(message.content)
    : message.content

  return (
    <div className="flex gap-3 justify-start">
      <div className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center mt-0.5"
        style={{ background: 'rgba(124,92,252,0.15)', border: '1px solid rgba(124,92,252,0.25)' }}>
        <Sparkles size={13} style={{ color: '#A78BFA' }} />
      </div>
      <div className="max-w-[85%] flex flex-col gap-2">
        {textContent && (
          <div className="rounded-lg rounded-bl-sm px-4 py-3 text-sm leading-relaxed"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}>
            <div className="prose-sm max-w-none">
              <ReactMarkdown
                components={{
                  p: ({ children }) => <p className="mb-2 last:mb-0" style={{ color: 'var(--text-primary)' }}>{children}</p>,
                  strong: ({ children }) => <strong className="font-semibold" style={{ color: 'var(--accent-violet)' }}>{children}</strong>,
                  ul: ({ children }) => <ul className="list-none space-y-1 my-2">{children}</ul>,
                  li: ({ children }) => (
                    <li className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full mt-2 shrink-0" style={{ background: '#7C5CFC' }} />
                      <span style={{ color: 'var(--text-primary)' }}>{children}</span>
                    </li>
                  ),
                }}
              >
                {textContent}
              </ReactMarkdown>
            </div>
            <p className="text-[10px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
              {message.timestamp.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
        )}

        {/* Render structured blocks */}
        {message.structured?.type === 'study_plan' && (
          <StudyPlanBlock
            blocks={message.structured.blocks}
            storageKey={`study-plan-msg-${message.id}`}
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

export function AgentChat({ initialContext, loading = false, initialPrompt, studyHours, preferredStartTime, examOverrides }: AgentChatProps) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [welcomed, setWelcomed] = useState(false)
  const [activeFlow, setActiveFlow] = useState<'quiz' | 'explain' | null>(null)
  const [initialPromptSent, setInitialPromptSent] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (initialContext && !welcomed) {
      const firstName = firstNameOf(initialContext.student, 'there')
      setMessages([{
        id: 'welcome',
        role: 'assistant',
        content: `Hey ${firstName}! I know your courses, upcoming exams, and syllabus progress. What do you want to work on today?`,
        timestamp: new Date(),
      }])
      setWelcomed(true)
    }
  }, [initialContext, welcomed])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading, activeFlow])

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

      try {
        const res = await fetch('/api/agent/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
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
          }),
        })

        const data = await res.json()
        if (!res.ok) throw new Error(data.detail || data.error || `API error ${res.status}`)

        const rawContent: string = data.response ?? data.reply ?? data.content ?? 'No response.'
        const structured = parseStructured(rawContent)

        // Show feedback buttons on explanation responses
        const isExplanation =
          trimmed.toLowerCase().includes('explain') ||
          trimmed.toLowerCase().includes('what is') ||
          trimmed.toLowerCase().includes('how does')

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
      }
    },
    [messages, isLoading, initialContext, studyHours, preferredStartTime, examOverrides]
  )

  // Auto-send initialPrompt (e.g. from topic picker on progress page).
  // Declared after sendMessage so it isn't referenced before initialization.
  useEffect(() => {
    if (initialPrompt && welcomed && !initialPromptSent && !isLoading) {
      setInitialPromptSent(true)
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

  if (loading) {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-3">
        <div className="w-8 h-8 rounded-full flex items-center justify-center"
          style={{ background: 'rgba(124,92,252,0.15)' }}>
          <Sparkles size={15} style={{ color: '#A78BFA' }} className="animate-pulse" />
        </div>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Loading your data...</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full" style={{ background: 'var(--bg-base)' }}>
      {/* Messages scroll area */}
      <div className="flex-1 overflow-y-auto px-4 py-5 flex flex-col gap-4">
        {messages.map((msg) =>
          msg.role === 'user' ? (
            <div key={msg.id} className="flex gap-3 justify-end">
              <div className="max-w-[80%] text-white rounded-lg rounded-br-sm px-4 py-3 text-sm leading-relaxed"
                style={{ background: 'linear-gradient(135deg,#7C5CFC,#4F8EF7)', boxShadow: '0 4px 16px rgba(124,92,252,0.3)' }}>
                <p>{msg.content}</p>
                <p className="text-[10px] text-white/60 mt-1.5">
                  {msg.timestamp.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>
          ) : (
            <AssistantMessage key={msg.id} message={msg} onFeedback={handleFeedback} />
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
        <div ref={bottomRef} />
      </div>

      {/* Quick actions */}
      <div className="px-4 py-2 shrink-0" style={{ background: 'var(--bg-surface)', borderTop: '1px solid var(--border-subtle)' }}>
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 pt-1">
          {QUICK_ACTIONS.map((action) => (
            <button
              key={action.label}
              onClick={() => {
                if (action.flow) setActiveFlow(action.flow)
                else if (action.prompt) sendMessage(action.prompt)
              }}
              disabled={isLoading}
              className="shrink-0 text-xs rounded-full px-3 py-1.5 transition-all disabled:opacity-40 whitespace-nowrap font-medium"
              style={{ background: 'rgba(124,92,252,0.08)', border: '1px solid rgba(124,92,252,0.2)', color: '#A78BFA' }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(124,92,252,0.15)' }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = 'rgba(124,92,252,0.08)' }}
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>

      {/* Input */}
      <div className="px-4 pb-6 pt-3 shrink-0" style={{ background: 'var(--bg-surface)' }}>
        <div className="flex items-end gap-3 rounded-lg px-4 py-3 transition-all"
          style={{ background: 'var(--bg-input)', border: '1px solid var(--border-mid)' }}>
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value)
              e.target.style.height = 'auto'
              e.target.style.height = Math.min(e.target.scrollHeight, 128) + 'px'
            }}
            onKeyDown={handleKeyDown}
            placeholder="Ask Framer anything..."
            rows={1}
            disabled={isLoading}
            className="flex-1 bg-transparent text-sm resize-none outline-none max-h-32 disabled:opacity-50 leading-relaxed"
            style={{ color: 'var(--text-primary)' }}
          />
          <button
            onClick={() => sendMessage(input)}
            disabled={!input.trim() || isLoading}
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 disabled:opacity-30 hover:opacity-90 transition-opacity"
            style={{ background: 'linear-gradient(135deg,#7C5CFC,#4F8EF7)', boxShadow: '0 0 12px rgba(124,92,252,0.4)' }}
            aria-label="Send message"
          >
            <ArrowUp className="w-4 h-4 text-white" />
          </button>
        </div>
        <p className="text-[11px] text-center mt-2" style={{ color: 'var(--text-muted)' }}>
          Framer knows your IIUC syllabus and schedule
        </p>
      </div>
    </div>
  )
}
