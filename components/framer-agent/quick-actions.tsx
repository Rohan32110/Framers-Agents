'use client'

const actions = [
  { label: "Today's plan", message: "Build me a study plan for today" },
  { label: "Upcoming exams", message: "What exams and deadlines do I have coming up?" },
  { label: "Quiz me", message: "Quiz me on my weakest topics right now" },
  { label: "My progress", message: "How am I doing across all my courses?" },
  { label: "Explain a topic", message: "I want you to explain a topic from my syllabus" },
  { label: "I'm falling behind", message: "I think I'm falling behind, help me make a recovery plan" },
]

export function QuickActions({
  onSelect,
  disabled,
}: {
  onSelect: (msg: string) => void
  disabled?: boolean
}) {
  return (
    <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1" role="toolbar" aria-label="Quick actions">
      {actions.map((action) => (
        <button
          key={action.label}
          onClick={() => onSelect(action.message)}
          disabled={disabled}
          className="flex items-center px-3 py-2 rounded-xl border border-[#E8E8EC] bg-white text-[13px] font-medium text-[#0A0A0F] whitespace-nowrap shrink-0 hover:border-sky-accent/40 hover:bg-[#EEF0FF] hover:text-sky-accent transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {action.label}
        </button>
      ))}
    </div>
  )
}
