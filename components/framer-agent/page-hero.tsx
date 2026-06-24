import Image from 'next/image'
import type { ReactNode, ElementType } from 'react'

interface PageHeroProps {
  Icon: ElementType
  eyebrow?: string
  title: string
  description: string
  stats?: ReactNode        // pill row shown below description
  aside?: ReactNode        // legacy slot — ignored (use stats instead)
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
      className="stat-pill flex flex-col items-center gap-0.5 px-4 py-2.5 rounded-xl"
      style={{
        background: 'rgba(255,255,255,0.07)',
        border: '1px solid rgba(255,255,255,0.12)',
        backdropFilter: 'blur(8px)',
      }}
    >
      <span
        className="text-xl font-bold leading-none"
        style={{ color: valueColor ?? '#A78BFA', fontFamily: 'var(--font-display)' }}
      >
        {value}
      </span>
      <span className="text-[9px] font-bold uppercase tracking-[0.12em]" style={{ color: 'rgba(255,255,255,0.40)' }}>
        {label}
      </span>
    </div>
  )
}

// ── Page hero ─────────────────────────────────────────────────────────────────
export function PageHero({
  Icon,
  eyebrow,
  title,
  description,
  stats,
  aside,
  className = '',
  accentColor = 'violet',
}: PageHeroProps) {
  const a = accentMap[accentColor]

  // Legacy: if only `aside` is passed (old pages), render it in stats position
  const statsContent = stats ?? aside

  return (
    <header
      className={`page-hero relative overflow-hidden rounded-lg ${className}`}
      data-accent={accentColor}
      style={{
        background: a.bg,
        border: `1px solid ${a.border}`,
        boxShadow: `0 8px 32px rgba(0,0,0,0.35), 0 0 0 1px ${a.border}`,
        minHeight: '160px',
      }}
    >
      {/* Animated gradient border glow */}
      <div
        className="pointer-events-none absolute inset-0 rounded-lg"
        style={{
          background: `linear-gradient(135deg, ${a.glow} 0%, transparent 40%, ${a.glow2} 100%)`,
          opacity: 0.5,
        }}
        aria-hidden="true"
      />

      {/* Top-left glow blob */}
      <div
        className="pointer-events-none absolute -top-12 -left-12 w-56 h-56 rounded-full"
        style={{ background: `radial-gradient(circle, ${a.glow} 0%, transparent 65%)`, filter: 'blur(40px)' }}
        aria-hidden="true"
      />

      {/* Dot-grid pattern */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.07) 1px, transparent 1px)',
          backgroundSize: '22px 22px',
        }}
        aria-hidden="true"
      />

      {/* Animated gradient border shimmer */}
      <div
        className="pointer-events-none absolute inset-0 rounded-lg"
        style={{
          background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.04) 50%, transparent 100%)',
          animation: 'shimmer-slide 4s ease-in-out infinite',
        }}
        aria-hidden="true"
      />

      {/* Content */}
      <div className="relative flex items-stretch justify-between gap-6 px-7 py-6 md:px-8 md:py-7">

        {/* Left: text + stats */}
        <div className="flex flex-col justify-between gap-4 flex-1 min-w-0">
          <div>
            {eyebrow && (
              <p
                className="text-[10px] font-bold uppercase tracking-[0.18em] mb-2"
                style={{ color: a.eyebrow }}
              >
                {eyebrow}
              </p>
            )}
            <h1
              className="text-2xl md:text-3xl font-bold leading-tight"
              style={{
                color: '#FFFFFF',
                fontFamily: 'var(--font-display)',
                letterSpacing: '-0.025em',
                textShadow: '0 2px 12px rgba(0,0,0,0.4)',
              }}
            >
              {title}
            </h1>
            <p
              className="text-sm mt-2 leading-relaxed max-w-lg"
              style={{ color: 'rgba(255,255,255,0.55)' }}
            >
              {description}
            </p>
          </div>

          {/* Stats row */}
          {statsContent && (
            <div className="flex items-center gap-2 flex-wrap">
              {statsContent}
            </div>
          )}
        </div>

        {/* Right: mascot */}
        <div
          className="shrink-0 hidden sm:flex items-center justify-center self-center"
          style={{ marginRight: '-8px' }}
        >
          <div className="relative">
            {/* Glow behind mascot */}
            <div
              className="absolute inset-0 rounded-full"
              style={{
                background: `radial-gradient(circle, ${a.glow} 0%, transparent 70%)`,
                filter: 'blur(20px)',
                transform: 'scale(1.4)',
              }}
            />
            <Image
              src="/frameragent.png"
              alt="Framer mascot"
              width={110}
              height={110}
              className="relative drop-shadow-2xl"
              style={{
                filter: `drop-shadow(0 0 20px ${a.glow}) drop-shadow(0 4px 12px rgba(0,0,0,0.5))`,
                animation: 'mascot-float 4s ease-in-out infinite',
              }}
              priority
            />
          </div>
        </div>
      </div>
    </header>
  )
}
