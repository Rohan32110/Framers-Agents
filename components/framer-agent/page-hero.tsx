import Image from 'next/image'
import type { ReactNode, ElementType } from 'react'

interface PageHeroProps {
  Icon: ElementType
  eyebrow?: string
  title: string
  description: string
  stats?: ReactNode        // pill row shown in the hero
  aside?: ReactNode        // card rendered BESIDE the hero (e.g. <AgentActivity/>)
  className?: string
  accentColor?: 'violet' | 'cyan' | 'amber' | 'red' | 'green'
}

const accentMap = {
  violet: {
    eyebrow: '#BFD4FB',
    glow:    'rgba(79,107,237,0.40)',
    glow2:   'rgba(56,189,248,0.22)',
    border:  'rgba(79,107,237,0.28)',
    bg:      'linear-gradient(135deg,#3A4A6B 0%,#2C3A57 45%,#243349 100%)',
  },
  cyan: {
    eyebrow: '#67E8F9',
    glow:    'rgba(6,182,212,0.40)',
    glow2:   'rgba(59,126,246,0.20)',
    border:  'rgba(6,182,212,0.28)',
    bg:      'linear-gradient(135deg,#060E1A 0%,#0B1E2E 40%,#060E1E 100%)',
  },
  amber: {
    eyebrow: '#FCD34D',
    glow:    'rgba(245,158,11,0.40)',
    glow2:   'rgba(249,115,22,0.20)',
    border:  'rgba(245,158,11,0.28)',
    bg:      'linear-gradient(135deg,#150F00 0%,#231700 40%,#150F00 100%)',
  },
  red: {
    eyebrow: '#FCA5A5',
    glow:    'rgba(239,68,68,0.38)',
    glow2:   'rgba(249,115,22,0.18)',
    border:  'rgba(239,68,68,0.28)',
    bg:      'linear-gradient(135deg,#1A0606 0%,#240A0A 40%,#1A0606 100%)',
  },
  green: {
    eyebrow: '#6EE7B7',
    glow:    'rgba(16,185,129,0.38)',
    glow2:   'rgba(6,182,212,0.18)',
    border:  'rgba(16,185,129,0.28)',
    bg:      'linear-gradient(135deg,#051410 0%,#091E18 40%,#051410 100%)',
  },
}

// ── Stat pill ─────────────────────────────────────────────────────────────────
// Used inside the hero stats row AND exported for use in aside (legacy)
export function StatPill({ value, label, valueColor }: { value: string | number; label: string; valueColor?: string }) {
  return (
    <div
      className="stat-pill flex items-center gap-1.5 px-2.5 py-1 rounded-lg"
      style={{
        background: 'rgba(255,255,255,0.08)',
        border: '1px solid rgba(255,255,255,0.12)',
        backdropFilter: 'blur(8px)',
      }}
    >
      <span
        className="text-sm font-semibold leading-none"
        style={{ color: valueColor ?? '#A78BFA', fontFamily: 'var(--font-display)' }}
      >
        {value}
      </span>
      <span className="text-[9px] font-semibold uppercase tracking-widest leading-none" style={{ color: 'rgba(255,255,255,0.45)' }}>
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
  accentColor = 'violet',
}: PageHeroProps) {
  const a = accentMap[accentColor]

  const hero = (
    <header
      className={`page-hero relative overflow-hidden rounded-xl flex-1 min-w-0 ${className}`}
      data-accent={accentColor}
      style={{
        background: a.bg,
        border: `1px solid ${a.border}`,
        boxShadow: `0 4px 24px rgba(0,0,0,0.22)`,
      }}
    >
      {/* Soft accent glow */}
      <div
        className="pointer-events-none absolute inset-0 rounded-xl"
        style={{
          background: `linear-gradient(100deg, ${a.glow} 0%, transparent 58%)`,
          opacity: 0.4,
        }}
        aria-hidden="true"
      />
      {/* Subtle grid texture for an agentic feel */}
      <div
        className="pointer-events-none absolute inset-0 rounded-xl"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.05) 1px, transparent 0)',
          backgroundSize: '22px 22px',
          opacity: 0.5,
        }}
        aria-hidden="true"
      />

      {/* Content — ~2x thicker, two-line layout with breathing room */}
      <div className="relative flex flex-col justify-center gap-3 px-6 py-6 md:px-8 md:py-7 min-h-28 md:min-h-32">
        <div className="flex items-center gap-4 min-w-0">
          <div className="shrink-0 relative w-11 h-11 md:w-12 md:h-12">
            <Image
              src="/frameragent.png"
              alt=""
              fill
              className="object-contain"
              style={{ filter: `drop-shadow(0 0 12px ${a.glow})` }}
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-3 min-w-0">
              <h1
                className="text-xl md:text-2xl font-semibold leading-tight truncate"
                style={{ color: '#FFFFFF', fontFamily: 'var(--font-display)', letterSpacing: '-0.02em' }}
              >
                {title}
              </h1>
              {eyebrow && (
                <span
                  className="hidden md:inline text-[10px] font-semibold uppercase tracking-[0.18em] shrink-0"
                  style={{ color: a.eyebrow }}
                >
                  {eyebrow}
                </span>
              )}
            </div>
            <p
              className="text-[13px] md:text-sm leading-snug mt-1 line-clamp-2"
              style={{ color: 'rgba(255,255,255,0.62)' }}
            >
              {description}
            </p>
          </div>
        </div>

        {/* Stats row */}
        {stats && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {stats}
          </div>
        )}
      </div>
    </header>
  )

  // When an aside (e.g. the live agent-activity card) is provided, lay it out
  // beside the hero on wide screens and stacked below on narrow ones.
  if (aside) {
    return (
      <div className="flex flex-col lg:flex-row gap-3 items-stretch">
        {hero}
        <div className="w-full lg:w-75 xl:w-85 shrink-0">{aside}</div>
      </div>
    )
  }

  return hero
}
