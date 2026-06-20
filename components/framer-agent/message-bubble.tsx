'use client'

import ReactMarkdown from 'react-markdown'
import { Sparkles } from 'lucide-react'

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

function formatTime(date: Date) {
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })
}

export function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === 'user'

  if (isUser) {
    return (
      <div className="flex justify-end mb-3">
        <div className="max-w-[75%]">
          <div className="bg-[#6C63FF] text-white text-[14px] leading-relaxed px-4 py-3 rounded-[18px_18px_4px_18px]">
            {message.content}
          </div>
          <p className="text-[11px] text-[#9999AA] mt-1 text-right pr-1">
            {formatTime(message.timestamp)}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-start gap-2.5 mb-3">
      <div className="w-7 h-7 rounded-lg bg-[#EEF0FF] flex items-center justify-center shrink-0 mt-0.5">
        <Sparkles className="w-3.5 h-3.5 text-[#6C63FF]" />
      </div>
      <div className="max-w-[80%]">
        <div className="bg-[#F7F7F8] border border-[#E8E8EC] text-[#0A0A0F] text-[14px] leading-relaxed px-4 py-3 rounded-[4px_18px_18px_18px]">
          <ReactMarkdown
            components={{
              p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
              strong: ({ children }) => (
                <strong className="font-semibold text-[#0A0A0F]">{children}</strong>
              ),
              ul: ({ children }) => <ul className="list-none space-y-1 my-2">{children}</ul>,
              li: ({ children }) => (
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#6C63FF] mt-2 shrink-0" />
                  <span>{children}</span>
                </li>
              ),
              ol: ({ children }) => (
                <ol className="list-decimal list-inside space-y-1 my-2 ml-1">{children}</ol>
              ),
              code: ({ children }) => (
                <code className="bg-[#EEF0FF] text-[#6C63FF] px-1.5 py-0.5 rounded text-[12px] font-mono">
                  {children}
                </code>
              ),
              h3: ({ children }) => (
                <h3 className="font-semibold text-[13px] text-[#0A0A0F] mt-3 mb-1 first:mt-0">
                  {children}
                </h3>
              ),
            }}
          >
            {message.content}
          </ReactMarkdown>
        </div>
        <p className="text-[11px] text-[#9999AA] mt-1 pl-1">{formatTime(message.timestamp)}</p>
      </div>
    </div>
  )
}
