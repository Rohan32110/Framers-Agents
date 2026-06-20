'use client'

interface QuickAction {
  label: string
  icon: string
  message: string
}

const QUICK_ACTIONS: QuickAction[] = [
  { label: "Today's plan", icon: '📅', message: 'Build me a study plan for today' },
  { label: 'Upcoming exams', icon: '⚠️', message: 'What exams and deadlines do I have coming up?' },
  { label: 'Quiz me', icon: '📝', message: 'Quiz me on my weakest topics right now' },
  { label: 'My progress', icon: '📊', message: 'How am I doing across all my courses?' },
  { label: 'Explain a topic', icon: '💡', message: 'I want you to explain a topic from my syllabus' },
  { label: "I'm falling behind", icon: '🚨', message: "I think I'm falling behind, help me make a recovery plan" },
]

interface QuickActionsProps {
  onAction: (message: string) => void
  disabled?: boolean
}

export function QuickActions({ onAction, disabled }: QuickActionsProps) {
  return (
    <div className="flex gap-2 overflow-x-auto px-4 py-2 no-scrollbar" role="toolbar" aria-label="Quick actions">
      {QUICK_ACTIONS.map((action) => (
        <button
          key={action.label}
          onClick={() => onAction(action.message)}
          disabled={disabled}
          className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#14141E] border border-white/10 text-[#A0A0B0] text-xs font-medium hover:border-[#6C63FF]/60 hover:text-white hover:bg-[#1A1A2E] transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
          aria-label={`Quick action: ${action.label}`}
        >
          <span aria-hidden="true">{action.icon}</span>
          <span>{action.label}</span>
        </button>
      ))}
    </div>
  )
}
