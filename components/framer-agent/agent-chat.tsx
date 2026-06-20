'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { MessageBubble, type Message } from './message-bubble'
import { TypingIndicator } from './typing-indicator'
import { QuickActions } from './quick-actions'
import { MorningCard } from './morning-card'
import { PushPrompt } from './push-prompt'
import type { StudentContext } from '@/lib/agent/context'

interface AgentChatProps {
  initialContext: StudentContext | null
  initialMessages: Message[]
  showMorningCard: boolean
}

export function AgentChat({ initialContext, initialMessages, showMorningCard }: AgentChatProps) {
  const [messages, setMessages] = useState<Message[]>(initialMessages)
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [showPushPrompt, setShowPushPrompt] = useState(false)
  const [morningCardDismissed, setMorningCardDismissed] = useState(!showMorningCard)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const chatContainerRef = useRef<HTMLDivElement>(null)

  const ctx = initialContext

  // Check if push notifications are already subscribed
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return
    navigator.serviceWorker.ready.then((reg) => {
      reg.pushManager.getSubscription().then((sub) => {
        if (!sub) setShowPushPrompt(true)
      })
    })
  }, [])

  // Register service worker
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        console.error('[AgentChat] SW registration failed:', err)
      })
    }
  }, [])

  // Auto-scroll to bottom
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, isLoading, scrollToBottom])

  // Handle mobile keyboard using visualViewport
  useEffect(() => {
    if (!window.visualViewport) return
    const handler = () => {
      const container = chatContainerRef.current
      if (!container) return
      const offsetFromBottom = window.innerHeight - (window.visualViewport?.height ?? window.innerHeight)
      container.style.paddingBottom = `${offsetFromBottom}px`
      scrollToBottom()
    }
    window.visualViewport.addEventListener('resize', handler)
    return () => window.visualViewport?.removeEventListener('resize', handler)
  }, [scrollToBottom])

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

      // Build history for API (exclude the message we just added)
      const history = messages.map((m) => ({ role: m.role, content: m.content }))

      try {
        const res = await fetch('/api/agent/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: trimmed, conversationHistory: history }),
        })

        if (!res.ok) {
          throw new Error(`API error ${res.status}`)
        }

        const data = await res.json()

        const assistantMsg: Message = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: data.response ?? "I'm having trouble thinking right now. Try again in a moment.",
          timestamp: new Date(),
        }
        setMessages((prev) => [...prev, assistantMsg])
      } catch (err) {
        console.error('[AgentChat] sendMessage error:', err)
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: "I'm having trouble thinking right now. Try again in a moment.",
            timestamp: new Date(),
          },
        ])
      } finally {
        setIsLoading(false)
      }
    },
    [messages, isLoading]
  )

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    sendMessage(input)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage(input)
    }
  }

  const firstName = ctx?.student.fullName.split(' ')[0] ?? 'there'
  const urgentEvents = (ctx?.upcomingEvents ?? []).filter((e) => e.daysUntil <= 3)
  const lowProgressCourses = (ctx?.courses ?? []).filter((c) => c.progressPercent < 30)

  return (
    <div
      ref={chatContainerRef}
      className="flex flex-col h-full bg-[#0A0A0F] text-white"
      style={{ minHeight: 0 }}
    >
      {/* Push notification prompt */}
      {showPushPrompt && (
        <PushPrompt onSubscribed={() => setShowPushPrompt(false)} />
      )}

      {/* Scrollable messages area */}
      <div className="flex-1 overflow-y-auto px-2 pt-4 pb-2" aria-live="polite" aria-label="Chat messages">
        {/* Morning briefing card */}
        {!morningCardDismissed && (
          <MorningCard
            firstName={firstName}
            urgentEvents={urgentEvents}
            lowProgressCourses={lowProgressCourses}
            onDismiss={() => setMorningCardDismissed(true)}
          />
        )}

        {/* Empty state */}
        {messages.length === 0 && morningCardDismissed && (
          <div className="flex flex-col items-center justify-center h-40 gap-3 text-center px-6">
            <div className="w-12 h-12 rounded-full bg-[#6C63FF]/20 flex items-center justify-center">
              <span className="text-2xl font-bold text-[#6C63FF]">F</span>
            </div>
            <p className="text-[#A0A0B0] text-sm">
              {"Ask me anything about your courses, exams, or study plan."}
            </p>
          </div>
        )}

        {/* Messages */}
        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} />
        ))}

        {/* Typing indicator */}
        {isLoading && <TypingIndicator />}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick actions */}
      <div className="border-t border-white/5 bg-[#0A0A0F]">
        <QuickActions onAction={sendMessage} disabled={isLoading} />
      </div>

      {/* Input area */}
      <div className="border-t border-white/5 bg-[#0A0A0F] px-4 py-3">
        <form onSubmit={handleSubmit} className="flex items-end gap-2">
          <div className="flex-1 relative">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => {
                setInput(e.target.value)
                // Auto-grow textarea
                e.target.style.height = 'auto'
                e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'
              }}
              onKeyDown={handleKeyDown}
              placeholder="Type a message..."
              rows={1}
              disabled={isLoading}
              className="w-full bg-[#14141E] border border-white/10 text-white placeholder-[#A0A0B0] rounded-2xl px-4 py-3 text-sm resize-none focus:outline-none focus:border-[#6C63FF]/60 transition-colors disabled:opacity-50 overflow-hidden leading-relaxed"
              aria-label="Message input"
              style={{ minHeight: '48px' }}
            />
          </div>
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="flex-shrink-0 w-11 h-11 rounded-2xl bg-[#6C63FF] hover:bg-[#5A52E0] flex items-center justify-center transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 shadow-lg shadow-[#6C63FF]/20"
            aria-label="Send message"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path
                d="M15.5 9L2.5 3l3 6-3 6 13-6z"
                fill="currentColor"
              />
            </svg>
          </button>
        </form>
      </div>
    </div>
  )
}
