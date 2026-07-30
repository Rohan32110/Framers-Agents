'use client'

import { BrandLogo } from '@/components/brand-logo'
import { AgentMarkdown } from '@/components/framer-agent/agent-markdown'
import { useTypewriter } from '@/hooks/use-typewriter'

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

function formatTime(date: Date) {
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
}

export function MessageBubble({
  message,
  animate = false,
}: {
  message: Message
  /** Type the reply out. Set only on the most recent assistant message. */
  animate?: boolean
}) {
  const isUser = message.role === 'user'
  const body = useTypewriter(message.content, animate && !isUser)

  if (isUser) {
    return (
      <div className="mb-3 flex justify-end">
        <div className="max-w-[75%]">
          <div className="rounded-[16px_16px_4px_16px] bg-sky-accent px-3.5 py-2.5 text-[13px] leading-relaxed text-white">
            {message.content}
          </div>
          <p className="mt-1 pr-1 text-right text-[11px] text-muted-foreground">
            {formatTime(message.timestamp)}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="mb-3 flex items-start gap-2.5">
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border bg-card">
        <BrandLogo size={16} />
      </span>
      <div className="max-w-[80%]">
        <div className="rounded-[4px_16px_16px_16px] border bg-card px-3.5 py-2.5 text-[13px] leading-relaxed text-foreground">
          <AgentMarkdown>{body}</AgentMarkdown>
          {animate && body.length < message.content.length && (
            <span className="ml-0.5 inline-block h-3.5 w-px animate-blink align-middle bg-foreground" />
          )}
        </div>
        <p className="mt-1 pl-1 text-[11px] text-muted-foreground">
          {formatTime(message.timestamp)}
        </p>
      </div>
    </div>
  )
}
