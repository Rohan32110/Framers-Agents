/**
 * Per-section hues — the ONLY place a feature colour is written down.
 *
 * Components import a token from here and never write a hue class inline.
 * Every hue is rendered as a *tinted surface* (5% tint in light, 15% in dark),
 * never as a solid saturated fill and never as coloured body text. That single
 * repeated formula is what makes the app read as one system.
 */

export type SectionKey =
  | 'home'
  | 'chat'
  | 'syllabus'
  | 'knowledge'
  | 'integrations'
  | 'workflows'
  | 'alerts'
  | 'settings'

type Hue = 'sky' | 'blue' | 'teal' | 'violet' | 'amber' | 'pink' | 'slate'

export interface SectionTheme {
  /** Tailwind hue used for the tinted surface + icon colour. */
  hue: Hue
  /** Tinted panel: border + background. Light 5% / dark 15%. */
  surface: string
  /** Icon colour inside a tinted panel. */
  icon: string
  /** Small dot / bullet marker. */
  dot: string
}

/** The tinted-surface formula. One implementation, applied identically. */
function surface(hue: Hue): SectionTheme {
  return {
    hue,
    surface: `rounded-xl border border-${hue}-200/60 dark:border-${hue}-800/40 bg-${hue}-500/5 dark:bg-${hue}-950/15`,
    icon: `text-${hue}-600 dark:text-${hue}-300`,
    dot: `bg-${hue}-500/70 dark:bg-${hue}-400/70`,
  }
}

export const sectionTheme: Record<SectionKey, SectionTheme> = {
  home:         surface('slate'),
  chat:         surface('sky'),
  syllabus:     surface('blue'),
  knowledge:    surface('violet'),
  integrations: surface('teal'),
  workflows:    surface('amber'),
  alerts:       surface('pink'),
  settings:     surface('slate'),
}

/** Map a pathname to its section theme. Falls back to the neutral slate hue. */
export function themeForPath(pathname: string): SectionTheme {
  if (pathname.startsWith('/framer-agent/chat')) return sectionTheme.chat
  if (pathname.startsWith('/framer-agent/progress')) return sectionTheme.syllabus
  if (pathname.startsWith('/framer-agent/knowledge-graph')) return sectionTheme.knowledge
  if (pathname.startsWith('/framer-agent/calendar')) return sectionTheme.integrations
  if (pathname.startsWith('/framer-agent/workflows')) return sectionTheme.workflows
  if (pathname.startsWith('/framer-agent/notifications')) return sectionTheme.alerts
  if (pathname.startsWith('/framer-agent/settings')) return sectionTheme.settings
  return sectionTheme.home
}

/**
 * Tailwind must see these class strings literally to emit them, since the
 * formula above builds them by interpolation. Keep in sync with `Hue`.
 */
export const HUE_SAFELIST = [
  'rounded-xl border border-sky-200/60 dark:border-sky-800/40 bg-sky-500/5 dark:bg-sky-950/15',
  'rounded-xl border border-blue-200/60 dark:border-blue-800/40 bg-blue-500/5 dark:bg-blue-950/15',
  'rounded-xl border border-teal-200/60 dark:border-teal-800/40 bg-teal-500/5 dark:bg-teal-950/15',
  'rounded-xl border border-violet-200/60 dark:border-violet-800/40 bg-violet-500/5 dark:bg-violet-950/15',
  'rounded-xl border border-amber-200/60 dark:border-amber-800/40 bg-amber-500/5 dark:bg-amber-950/15',
  'rounded-xl border border-pink-200/60 dark:border-pink-800/40 bg-pink-500/5 dark:bg-pink-950/15',
  'rounded-xl border border-slate-200/60 dark:border-slate-800/40 bg-slate-500/5 dark:bg-slate-950/15',
  'text-sky-600 dark:text-sky-300',
  'text-blue-600 dark:text-blue-300',
  'text-teal-600 dark:text-teal-300',
  'text-violet-600 dark:text-violet-300',
  'text-amber-600 dark:text-amber-300',
  'text-pink-600 dark:text-pink-300',
  'text-slate-600 dark:text-slate-300',
  'bg-sky-500/70 dark:bg-sky-400/70',
  'bg-blue-500/70 dark:bg-blue-400/70',
  'bg-teal-500/70 dark:bg-teal-400/70',
  'bg-violet-500/70 dark:bg-violet-400/70',
  'bg-amber-500/70 dark:bg-amber-400/70',
  'bg-pink-500/70 dark:bg-pink-400/70',
  'bg-slate-500/70 dark:bg-slate-400/70',
] as const
