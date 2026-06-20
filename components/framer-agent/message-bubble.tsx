'use client'

export interface Message {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
}

interface MessageBubbleProps {
  message: Message
}

function formatTime(date: Date) {
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

// Minimal markdown renderer: bold, bullet lists, code blocks, inline code
function renderMarkdown(text: string) {
  const lines = text.split('\n')
  const elements: React.ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]

    // Code block
    if (line.startsWith('```')) {
      const codeLines: string[] = []
      i++
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i])
        i++
      }
      elements.push(
        <pre
          key={i}
          className="bg-black/40 rounded-lg p-3 my-2 text-xs font-mono overflow-x-auto text-[#A0A0B0] border border-white/8"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      )
      i++
      continue
    }

    // Bullet list
    if (line.startsWith('- ') || line.startsWith('* ') || line.startsWith('• ')) {
      const listItems: string[] = []
      while (
        i < lines.length &&
        (lines[i].startsWith('- ') || lines[i].startsWith('* ') || lines[i].startsWith('• '))
      ) {
        listItems.push(lines[i].replace(/^[-*•] /, ''))
        i++
      }
      elements.push(
        <ul key={i} className="list-none space-y-1 my-2">
          {listItems.map((item, idx) => (
            <li key={idx} className="flex gap-2 items-start">
              <span className="text-[#6C63FF] mt-1 flex-shrink-0">•</span>
              <span>{inlineFormat(item)}</span>
            </li>
          ))}
        </ul>
      )
      continue
    }

    // Numbered list
    if (/^\d+\.\s/.test(line)) {
      const listItems: string[] = []
      let num = 1
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) {
        listItems.push(lines[i].replace(/^\d+\.\s/, ''))
        i++
        num++
      }
      elements.push(
        <ol key={i} className="list-none space-y-1 my-2">
          {listItems.map((item, idx) => (
            <li key={idx} className="flex gap-2 items-start">
              <span className="text-[#6C63FF] font-bold flex-shrink-0 min-w-[1.25rem]">{idx + 1}.</span>
              <span>{inlineFormat(item)}</span>
            </li>
          ))}
        </ol>
      )
      continue
    }

    // Heading
    if (line.startsWith('### ')) {
      elements.push(
        <h3 key={i} className="font-bold text-sm mt-3 mb-1 text-white">
          {inlineFormat(line.replace(/^### /, ''))}
        </h3>
      )
      i++
      continue
    }
    if (line.startsWith('## ')) {
      elements.push(
        <h2 key={i} className="font-bold text-base mt-3 mb-1 text-white">
          {inlineFormat(line.replace(/^## /, ''))}
        </h2>
      )
      i++
      continue
    }

    // Empty line
    if (line.trim() === '') {
      elements.push(<div key={i} className="h-2" />)
      i++
      continue
    }

    // Normal paragraph
    elements.push(
      <p key={i} className="leading-relaxed">
        {inlineFormat(line)}
      </p>
    )
    i++
  }

  return elements
}

function inlineFormat(text: string): React.ReactNode {
  // Split on **bold**, *italic*, and `code`
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-semibold text-white">{part.slice(2, -2)}</strong>
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={i}>{part.slice(1, -1)}</em>
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={i} className="bg-black/40 text-[#A0D8FF] text-xs px-1 rounded font-mono">
          {part.slice(1, -1)}
        </code>
      )
    }
    return part
  })
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === 'user'

  if (isUser) {
    return (
      <div className="flex justify-end mb-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
        <div className="flex flex-col items-end max-w-[80%]">
          <div className="bg-[#6C63FF] text-white px-4 py-3 rounded-[18px_18px_4px_18px] text-sm leading-relaxed shadow-sm">
            {message.content}
          </div>
          <span className="text-[#A0A0B0] text-[10px] mt-1 pr-1">{formatTime(message.timestamp)}</span>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-end gap-2 mb-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
      {/* Avatar */}
      <div className="flex-shrink-0 w-7 h-7 rounded-full bg-[#6C63FF] flex items-center justify-center text-white text-xs font-bold self-end mb-5">
        F
      </div>
      <div className="flex flex-col max-w-[80%]">
        <div className="bg-[#14141E] border border-white/8 text-white px-4 py-3 rounded-[18px_18px_18px_4px] text-sm shadow-sm">
          {renderMarkdown(message.content)}
        </div>
        <span className="text-[#A0A0B0] text-[10px] mt-1 pl-1">{formatTime(message.timestamp)}</span>
      </div>
    </div>
  )
}
