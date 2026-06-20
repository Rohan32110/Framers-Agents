'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { ArrowUp, Sparkles } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import type { StudentContext } from '@/lib/framedit-api'

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

interface AgentChatProps {
  initialContext: StudentContext | null
  loading?: boolean
}

const QUICK_ACTIONS = [
  { label: "Today's plan", prompt: "Give me a study plan for today based on my courses and upcoming exams." },
  { label: 'Upcoming exams', prompt: "What exams do I have coming up and what topics should I focus on?" },
  { label: 'Quiz me', prompt: "Quiz me on the weakest topics in my syllabus. Ask 3 questions one at a time." },
  { label: 'My progress', prompt: "How am I doing across all my courses? Give me an honest assessment." },
  { label: 'Explain a topic', prompt: "Which topic in my syllabus do I most need explained right now?" },
  { label: "I'm falling behind", prompt: "I'm falling behind. Help me make a realistic catch-up plan." },
]

function TypingIndicator() {
  return (
    <div className="flex items-center gap-3 px-1 py-2">
      <div className="w-7 h-7 rounded-full bg-[#6C63FF]/20 flex items-center justify-center shrink-0">
        <Sparkles size={13} className="text-[#9F99FF]" />
      </div>
      <div className="flex gap-1 items-center">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="w-1.5 h-1.5 rounded-full bg-[#8B8BA0] animate-bounce"
            style={{ animationDelay: `${i * 120}ms` }}
          />
        ))}
      </div>
    </div>
  )
}

export function AgentChat({ initialContext, loading = false }: AgentChatProps) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [welcomed, setWelcomed] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Set welcome message once context loads
  useEffect(() => {
    if (initialContext && !welcomed) {
      const firstName =
        initialContext.student?.fullName?.split(' ')[0] ??
        initialContext.student?.name?.split(' ')[0] ??
        'there'
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          content: `Hey ${firstName}! What do you want to work on today? I know your courses, upcoming exams, and syllabus progress — just ask.`,
          timestamp: new Date(),
        },
      ])
      setWelcomed(true)
    }
  }, [initialContext, welcomed])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim()
      if (!trimmed || isLoading) return

      const userMsg: Message = {
        id: crypto.randomUUID(),
        role: 'user',
        content: trimmed,
        timestamp: new Date(),
      }

      setMessages((prev) => [...prev, userMsg])
      setInput('')
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto'
      }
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
          }),
        })

        const data = await res.json()

        if (!res.ok) {
          throw new Error(data.detail || data.error || `API error ${res.status}`)
        }

        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: data.response ?? data.reply ?? data.content ?? 'No response.',
            timestamp: new Date(),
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
    [messages, isLoading, initialContext]
  )

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(input)
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col h-full items-center justify-center gap-3">
        <div className="w-8 h-8 rounded-full bg-[#6C63FF]/20 flex items-center justify-center">
          <Sparkles size={15} className="text-[#9F99FF] animate-pulse" />
        </div>
        <p className="text-[#8B8BA0] text-sm">Loading your data...</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full bg-[#0A0A0F]" style={{ height: 'calc(100vh - 0px)' }}>
      {/* Messages scroll area */}
      <div className="flex-1 overflow-y-auto px-4 py-5 flex flex-col gap-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.role === 'assistant' && (
              <div className="shrink-0 w-7 h-7 rounded-full bg-[#6C63FF]/20 flex items-center justify-center mt-0.5">
                <Sparkles size={13} className="text-[#9F99FF]" />
              </div>
            )}
            <div
              className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-[#6C63FF] text-white rounded-br-sm'
                  : 'bg-[#1A1A2E] text-[#E0E0F0] rounded-bl-sm'
              }`}
            >
              {msg.role === 'assistant' ? (
                <div className="prose-sm prose-invert max-w-none">
                  <ReactMarkdown>{msg.content}</ReactMarkdown>
                </div>
              ) : (
                <p>{msg.content}</p>
              )}
              <p className={`text-[10px] mt-1.5 ${msg.role === 'user' ? 'text-white/50' : 'text-[#8B8BA0]'}`}>
                {msg.timestamp.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          </div>
        ))}

        {isLoading && <TypingIndicator />}
        <div ref={bottomRef} />
      </div>

      {/* Quick actions */}
      <div className="px-4 py-2 shrink-0">
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {QUICK_ACTIONS.map((action) => (
            <button
              key={action.label}
              onClick={() => sendMessage(action.prompt)}
              disabled={isLoading}
              className="shrink-0 text-xs text-[#8B8BA0] border border-white/10 rounded-full px-3 py-1.5 hover:border-[#6C63FF]/50 hover:text-white transition-colors disabled:opacity-40 whitespace-nowrap"
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>

      {/* Input */}
      <div className="px-4 pb-6 pt-2 shrink-0">
        <div className="flex items-end gap-3 bg-[#1A1A2E] rounded-2xl border border-white/8 px-4 py-3 focus-within:border-[#6C63FF]/50 transition-colors">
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
            className="flex-1 bg-transparent text-sm text-white placeholder:text-[#8B8BA0] resize-none outline-none max-h-32 disabled:opacity-50 leading-relaxed"
          />
          <button
            onClick={() => sendMessage(input)}
            disabled={!input.trim() || isLoading}
            className="w-8 h-8 rounded-xl bg-[#6C63FF] flex items-center justify-center shrink-0 disabled:opacity-30 hover:bg-[#5A52E8] transition-colors"
            aria-label="Send message"
          >
            <ArrowUp className="w-4 h-4 text-white" />
          </button>
        </div>
        <p className="text-[11px] text-[#8B8BA0]/60 text-center mt-2">
          Framer knows your IIUC syllabus and schedule
        </p>
      </div>
    </div>
  )
}
