'use client'

export function TypingIndicator() {
  return (
    <div className="flex items-end gap-2 mb-4">
      {/* Avatar */}
      <div className="flex-shrink-0 w-7 h-7 rounded-full bg-[#6C63FF] flex items-center justify-center text-white text-xs font-bold">
        F
      </div>
      <div className="bg-[#14141E] border border-white/8 rounded-[18px_18px_18px_4px] px-4 py-3">
        <div className="flex gap-1 items-center h-4">
          <span
            className="w-2 h-2 rounded-full bg-[#6C63FF] animate-bounce"
            style={{ animationDelay: '0ms', animationDuration: '1s' }}
          />
          <span
            className="w-2 h-2 rounded-full bg-[#6C63FF] animate-bounce"
            style={{ animationDelay: '150ms', animationDuration: '1s' }}
          />
          <span
            className="w-2 h-2 rounded-full bg-[#6C63FF] animate-bounce"
            style={{ animationDelay: '300ms', animationDuration: '1s' }}
          />
        </div>
      </div>
    </div>
  )
}
