export default function FramerAgentLoading() {
  return (
    <div className="flex flex-col h-screen bg-[#0A0A0F]">
      {/* Header skeleton */}
      <div className="flex items-center gap-3 px-4 h-14 border-b border-white/5">
        <div className="w-8 h-8 rounded-full bg-[#14141E] animate-pulse" />
        <div className="flex flex-col gap-1.5">
          <div className="w-24 h-3.5 rounded bg-[#14141E] animate-pulse" />
          <div className="w-36 h-2.5 rounded bg-[#14141E] animate-pulse" />
        </div>
      </div>

      {/* Morning card skeleton */}
      <div className="mx-4 mt-4 rounded-2xl border border-white/5 bg-[#14141E] p-4 animate-pulse">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-5 h-5 rounded-full bg-white/5" />
          <div className="w-40 h-4 rounded bg-white/5" />
        </div>
        <div className="w-56 h-3 rounded bg-white/5 mb-3" />
        <div className="flex flex-col gap-2">
          <div className="h-10 rounded-xl bg-red-500/5" />
          <div className="h-10 rounded-xl bg-amber-500/5" />
          <div className="h-10 rounded-xl bg-blue-500/5" />
        </div>
        <div className="mt-4 h-10 rounded-xl bg-[#6C63FF]/20" />
      </div>

      {/* Messages skeleton */}
      <div className="flex-1 px-2 pt-4 space-y-4">
        <div className="flex items-end gap-2">
          <div className="w-7 h-7 rounded-full bg-[#14141E] animate-pulse flex-shrink-0" />
          <div className="w-3/4 h-16 rounded-[18px_18px_18px_4px] bg-[#14141E] animate-pulse" />
        </div>
        <div className="flex justify-end">
          <div className="w-1/2 h-10 rounded-[18px_18px_4px_18px] bg-[#6C63FF]/20 animate-pulse" />
        </div>
        <div className="flex items-end gap-2">
          <div className="w-7 h-7 rounded-full bg-[#14141E] animate-pulse flex-shrink-0" />
          <div className="w-2/3 h-12 rounded-[18px_18px_18px_4px] bg-[#14141E] animate-pulse" />
        </div>
      </div>

      {/* Quick actions skeleton */}
      <div className="border-t border-white/5 px-4 py-2 flex gap-2 overflow-hidden">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="flex-shrink-0 w-28 h-8 rounded-full bg-[#14141E] animate-pulse" />
        ))}
      </div>

      {/* Input skeleton */}
      <div className="border-t border-white/5 px-4 py-3 flex gap-2">
        <div className="flex-1 h-12 rounded-2xl bg-[#14141E] animate-pulse" />
        <div className="w-11 h-11 rounded-2xl bg-[#6C63FF]/30 animate-pulse" />
      </div>
    </div>
  )
}
