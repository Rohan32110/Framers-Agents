export default function FramerAgentLoading() {
  return (
    <div className="flex flex-col h-screen bg-background">
      {/* Header skeleton */}
      <div className="flex items-center gap-3 px-5 h-14 border-b border-border" style={{ background: 'var(--card)' }}>
        <div className="w-8 h-8 rounded-full bg-muted animate-pulse" />
        <div className="flex flex-col gap-1.5">
          <div className="w-24 h-3.5 rounded bg-muted animate-pulse" />
          <div className="w-36 h-2.5 rounded bg-muted animate-pulse" />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-5 md:p-8 flex flex-col gap-8">
        {/* Greeting skeleton */}
        <div className="flex flex-col gap-2">
          <div className="w-20 h-3 rounded bg-muted animate-pulse" />
          <div className="w-64 h-8 rounded-lg bg-muted animate-pulse" />
          <div className="w-48 h-3.5 rounded bg-muted animate-pulse" />
        </div>

        {/* Snapshot cards skeleton */}
        <div className="flex gap-3 overflow-hidden">
          {[1, 2, 3].map((i) => (
            <div key={i} className="shrink-0 w-48 h-28 rounded-lg bg-muted animate-pulse" />
          ))}
        </div>

        {/* Course grid skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-24 rounded-lg bg-muted animate-pulse" />
          ))}
        </div>

        {/* Timeline skeleton */}
        <div className="rounded-lg border border-border overflow-hidden" style={{ background: 'var(--card)' }}>
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3 border-b border-border last:border-0">
              <div className="w-2 h-2 rounded-full bg-muted animate-pulse" />
              <div className="flex-1 flex flex-col gap-1.5">
                <div className="h-3.5 w-48 rounded bg-muted animate-pulse" />
                <div className="h-2.5 w-32 rounded bg-muted animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
