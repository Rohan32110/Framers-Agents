'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { MessageBubble, type Message } from './message-bubble'
import { TypingIndicator } from './typing-indicator'
import { QuickActions } from './quick-actions'
import { MorningCard } from './morning-card'
import { ArrowUp, Sparkles } from 'lucide-react'
import type { StudentContext } from '@/lib/framedit-api'

interface AgentChatProps {
  initialContext: StudentContext | null
}

export function AgentChat({ initialContext }: AgentChatProps) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [morningCardDismissed, setMorningCardDismissed] = useState(false)

  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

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
      setIsLoading(true)

      try {
        const res = await fetch('/api/agent/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: trimmed,
            studentContext: initialContext,
            conversationHistory: messages.slice(-8).map((m) => ({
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
            content: data.response,
            timestamp: new Date(),
          },
        ])
      } catch (err: any) {
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: `Error: ${err.message}. Make sure your GROQ_API_KEY is set and the Supabase migration has been run.`,
            timestamp: new Date(),
          },
        ])
      } finally {
        setIsLoading(false)
      }
    },
    [messages, isLoading]
  )

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(input)
    }
  }

  const urgentExams = (initialContext?.upcomingExams ?? []).filter((e) => {
    const days = Math.ceil((new Date(e.date).getTime() - Date.now()) / 86400000)
    return days <= 3
  })
  const lowProgressCourses = (initialContext?.syllabusProgress ?? []).filter(
    (c) => c.total > 0 && c.completed / c.total < 0.3
  )
  const firstName = initialContext?.student.name.split(' ')[0] ?? 'there'

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {!morningCardDismissed && (
          <MorningCard
            firstName={firstName}
            urgentExams={urgentExams}
            lowProgressCourses={lowProgressCourses}
            onDismiss={() => {
              setMorningCardDismissed(true)
              sendMessage("Hey! Give me my daily briefing — what do I need to focus on today?")
            }}
          />
        )}

        {messages.length === 0 && morningCardDismissed && (
          <div className="flex flex-col items-center justify-center h-full py-16 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#EEF0FF] flex items-center justify-center mb-4">
              <Sparkles className="w-6 h-6 text-[#6C63FF]" />
            </div>
            <p className="text-[15px] font-medium text-[#0A0A0F] mb-1">Ask Framer anything</p>
            <p className="text-[13px] text-[#6B6B7A] max-w-xs leading-relaxed">
              I know your courses, your progress, and your upcoming exams. Try one of the buttons below.
            </p>
          </div>
        )}

        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}

        {isLoading && <TypingIndicator />}
        <div ref={bottomRef} />
      </div>

      {/* Quick actions */}
      <div className="px-4 py-2 border-t border-[#E8E8EC] shrink-0">
        <QuickActions onSelect={sendMessage} disabled={isLoading} />
      </div>

      {/* Input */}
      <div className="px-4 pb-4 pt-2 shrink-0">
        <div className="flex items-end gap-2 bg-[#F7F7F8] rounded-2xl border border-[#E8E8EC] px-4 py-3 focus-within:border-[#6C63FF] focus-within:ring-1 focus-within:ring-[#6C63FF]/20 transition-all">
          <textarea
            ref={inputRef}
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
            className="flex-1 bg-transparent text-[14px] text-[#0A0A0F] placeholder:text-[#9999AA] resize-none outline-none max-h-32 disabled:opacity-50 leading-relaxed"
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
        <p className="text-[11px] text-[#9999AA] text-center mt-2">
          Framer knows your IIUC syllabus and schedule
        </p>
      </div>
    </div>
  )
}
