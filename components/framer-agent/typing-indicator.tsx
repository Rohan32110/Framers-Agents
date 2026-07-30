import { BrandLogo } from '@/components/brand-logo'

export function TypingIndicator() {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border bg-card">
        <BrandLogo size={16} />
      </span>
      <div className="rounded-[4px_16px_16px_16px] border bg-card px-3.5 py-2.5">
        <div className="flex items-center gap-1.5">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="size-1.5 rounded-full bg-muted-foreground"
              style={{
                animation: 'blink-dot 1.2s cubic-bezier(0.22, 1, 0.36, 1) infinite',
                animationDelay: `${i * 150}ms`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
