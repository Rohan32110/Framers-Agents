'use client'

import { useState } from 'react'
import { ThumbsUp, ThumbsDown } from 'lucide-react'

interface FeedbackButtonsProps {
  messageId: string
  onFeedback?: (messageId: string, positive: boolean) => void
}

export function FeedbackButtons({ messageId, onFeedback }: FeedbackButtonsProps) {
  const [voted, setVoted] = useState<'up' | 'down' | null>(null)

  function handleVote(positive: boolean) {
    const vote = positive ? 'up' : 'down'
    setVoted(vote)
    onFeedback?.(messageId, positive)
  }

  if (voted) {
    return (
      <p className="text-[11px] text-muted-foreground pl-1 mt-1">
        {voted === 'up' ? 'Got it — noted.' : 'Got it — I will try a different approach next time.'}
      </p>
    )
  }

  return (
    <div className="flex items-center gap-2 mt-2 pl-1">
      <p className="text-[11px] text-muted-foreground">Did that help?</p>
      <button
        onClick={() => handleVote(true)}
        className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-emerald-700 transition-colors px-2 py-1 rounded-lg border border-border hover:border-emerald-300 hover:bg-emerald-50"
        aria-label="Yes, that helped"
      >
        <ThumbsUp size={11} />
        Yes
      </button>
      <button
        onClick={() => handleVote(false)}
        className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-red-700 transition-colors px-2 py-1 rounded-lg border border-border hover:border-red-300 hover:bg-red-50"
        aria-label="No, that did not help"
      >
        <ThumbsDown size={11} />
        No
      </button>
    </div>
  )
}
