import { Sparkles } from 'lucide-react'

export function TypingIndicator() {
  return (
    <div className="flex items-center gap-2.5 mb-3">
      <div className="w-7 h-7 rounded-lg bg-[#EEF0FF] flex items-center justify-center shrink-0">
        <Sparkles className="w-3.5 h-3.5 text-[#6C63FF]" />
      </div>
      <div className="bg-[#F7F7F8] border border-[#E8E8EC] px-4 py-3 rounded-[4px_18px_18px_18px]">
        <div className="flex items-center gap-1.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="w-1.5 h-1.5 rounded-full bg-[#9999AA] animate-bounce"
              style={{ animationDelay: `${i * 150}ms`, animationDuration: '1s' }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
