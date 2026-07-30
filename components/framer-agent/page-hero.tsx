import type { ReactNode, ElementType } from 'react'
import { BrandLogo } from '@/components/brand-logo'

interface PageHeroProps {
  Icon?: ElementType
  eyebrow?: string
  title: string
  description: string
  stats?: ReactNode        // pill row shown in the hero
  aside?: ReactNode        // card rendered BESIDE the hero (e.g. <AgentActivity/>)
  className?: string
  /** Retained for call-site compatibility; the hero is a single neutral
   *  surface now, so per-page accent gradients are intentionally ignored. */
  accentColor?: 'violet' | 'cyan' | 'amber' | 'red' | 'green'
}

// ── Stat pill ─────────────────────────────────────────────────────────────────
export function StatPill({
  value,
  label,
}: {
  value: string | number
  label: string
  /** Ignored — stat values are neutral. Kept so call sites need no edits. */
  valueColor?: string
}) {
  return (
    <div className="stat-pill flex items-center gap-1.5 rounded-md border bg-background/60 px-2 py-1">
      <span className="text-xs font-semibold leading-none text-foreground">{value}</span>
      <span className="text-[9px] font-semibold uppercase leading-none tracking-wider text-muted-foreground">
        {label}
      </span>
    </div>
  )
}

// ── Page hero ─────────────────────────────────────────────────────────────────
export function PageHero({
  eyebrow,
  title,
  description,
  stats,
  aside,
  className = '',
}: PageHeroProps) {
  const hero = (
    <header
      className={`page-hero relative min-w-0 flex-1 overflow-hidden rounded-xl border bg-card ${className}`}
    >
      <div className="relative flex flex-col justify-center gap-2.5 px-4 py-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <BrandLogo size={32} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-baseline gap-2.5">
              <h1 className="truncate text-base font-semibold leading-tight text-foreground">
                {title}
              </h1>
              {eyebrow && (
                <span className="hidden shrink-0 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground sm:inline">
                  {eyebrow}
                </span>
              )}
            </div>
            <p className="mt-1 line-clamp-2 text-xs leading-snug text-muted-foreground">
              {description}
            </p>
          </div>
        </div>

        {stats && <div className="flex flex-wrap items-center gap-1.5">{stats}</div>}
      </div>
    </header>
  )

  if (aside) {
    return (
      <div className="flex flex-col items-stretch gap-3 lg:flex-row">
        {hero}
        <div className="w-full shrink-0 lg:w-72 xl:w-80">{aside}</div>
      </div>
    )
  }

  return hero
}
