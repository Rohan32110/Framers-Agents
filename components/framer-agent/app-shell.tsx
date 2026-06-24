'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useState, useEffect } from 'react'
import { Sun, Moon } from 'lucide-react'

// ── Theme toggle ──────────────────────────────────────────────────────────────

function useTheme() {
  const [dark, setDark] = useState(false)

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'))
  }, [])

  function toggle() {
    const next = !dark
    setDark(next)
    if (next) {
      document.documentElement.classList.add('dark')
      localStorage.setItem('framer-theme', 'dark')
    } else {
      document.documentElement.classList.remove('dark')
      localStorage.setItem('framer-theme', 'light')
    }
  }

  return { dark, toggle }
}

// ── Animated SVG icons ────────────────────────────────────────────────────────

function IconHome({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 12L12 3L21 12V20C21 20.55 20.55 21 20 21H15V16H9V21H4C3.45 21 3 20.55 3 20V12Z"
        stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'}
        strokeWidth="1.8"
        strokeLinejoin="round"
        fill={active ? 'rgba(108,79,248,0.12)' : 'none'}
        className="transition-all duration-300"
      />
      {active && (
        <path d="M12 3L21 12" stroke="var(--accent-violet)" strokeWidth="1.8" strokeLinecap="round"
          style={{ animation: 'dash-draw 0.4s ease-out forwards', strokeDasharray: 20, strokeDashoffset: 20 }}
        />
      )}
    </svg>
  )
}

function IconChat({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M21 15C21 15.53 20.79 16.04 20.41 16.41C20.04 16.79 19.53 17 19 17H7L3 21V5C3 4.47 3.21 3.96 3.59 3.59C3.96 3.21 4.47 3 5 3H19C19.53 3 20.04 3.21 20.41 3.59C20.79 3.96 21 4.47 21 5V15Z"
        stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'}
        strokeWidth="1.8"
        strokeLinejoin="round"
        fill={active ? 'rgba(108,79,248,0.12)' : 'none'}
        className="transition-all duration-300"
      />
      {active && (
        <>
          <line x1="8" y1="9" x2="16" y2="9" stroke="var(--accent-violet)" strokeWidth="1.5" strokeLinecap="round"
            style={{ animation: 'dash-draw 0.3s 0.1s ease-out forwards', strokeDasharray: 10, strokeDashoffset: 10 }}
          />
          <line x1="8" y1="13" x2="13" y2="13" stroke="var(--accent-violet)" strokeWidth="1.5" strokeLinecap="round"
            style={{ animation: 'dash-draw 0.3s 0.2s ease-out forwards', strokeDasharray: 7, strokeDashoffset: 7 }}
          />
        </>
      )}
    </svg>
  )
}

function IconProgress({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="12" width="4" height="9" rx="1"
        fill={active ? 'var(--accent-violet)' : 'none'}
        stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'}
        strokeWidth="1.8"
        className="transition-all duration-300"
        style={active ? { animation: 'count-up 0.3s ease-out' } : {}}
      />
      <rect x="10" y="7" width="4" height="14" rx="1"
        fill={active ? 'rgba(108,79,248,0.6)' : 'none'}
        stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'}
        strokeWidth="1.8"
        className="transition-all duration-300"
        style={active ? { animation: 'count-up 0.3s 0.1s ease-out' } : {}}
      />
      <rect x="17" y="3" width="4" height="18" rx="1"
        fill={active ? 'rgba(108,79,248,0.4)' : 'none'}
        stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'}
        strokeWidth="1.8"
        className="transition-all duration-300"
        style={active ? { animation: 'count-up 0.3s 0.2s ease-out' } : {}}
      />
    </svg>
  )
}

function IconGraph({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="3"
        fill={active ? 'var(--accent-violet)' : 'none'}
        stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'}
        strokeWidth="1.8"
        className="transition-all duration-300"
      />
      <circle cx="4" cy="6" r="2"
        stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'}
        strokeWidth="1.5"
        fill={active ? 'rgba(108,79,248,0.3)' : 'none'}
        className="transition-all duration-300"
      />
      <circle cx="20" cy="6" r="2"
        stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'}
        strokeWidth="1.5"
        fill={active ? 'rgba(108,79,248,0.3)' : 'none'}
        className="transition-all duration-300"
      />
      <circle cx="4" cy="18" r="2"
        stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'}
        strokeWidth="1.5"
        fill={active ? 'rgba(108,79,248,0.3)' : 'none'}
        className="transition-all duration-300"
      />
      <circle cx="20" cy="18" r="2"
        stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'}
        strokeWidth="1.5"
        fill={active ? 'rgba(108,79,248,0.3)' : 'none'}
        className="transition-all duration-300"
      />
      <line x1="9.4" y1="10.4" x2="5.6" y2="7.4" stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'} strokeWidth="1.3" opacity={active ? 1 : 0.5} />
      <line x1="14.6" y1="10.4" x2="18.4" y2="7.4" stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'} strokeWidth="1.3" opacity={active ? 1 : 0.5} />
      <line x1="9.4" y1="13.6" x2="5.6" y2="16.6" stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'} strokeWidth="1.3" opacity={active ? 1 : 0.5} />
      <line x1="14.6" y1="13.6" x2="18.4" y2="16.6" stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'} strokeWidth="1.3" opacity={active ? 1 : 0.5} />
    </svg>
  )
}

function IconCalendar({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="4" width="18" height="18" rx="2.5"
        stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'}
        strokeWidth="1.8"
        fill={active ? 'rgba(108,79,248,0.1)' : 'none'}
        className="transition-all duration-300"
      />
      <line x1="3" y1="9" x2="21" y2="9" stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'} strokeWidth="1.6" opacity={active ? 0.8 : 0.5} />
      <line x1="8" y1="2" x2="8" y2="6" stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'} strokeWidth="1.8" strokeLinecap="round" />
      <line x1="16" y1="2" x2="16" y2="6" stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'} strokeWidth="1.8" strokeLinecap="round" />
      {active && (
        <>
          <circle cx="8" cy="14" r="1.2" fill="var(--accent-violet)" />
          <circle cx="12" cy="14" r="1.2" fill="var(--accent-violet)" opacity="0.6" />
          <circle cx="16" cy="14" r="1.2" fill="var(--accent-violet)" opacity="0.3" />
        </>
      )}
    </svg>
  )
}

function IconWorkflow({ active }: { active: boolean }) {
  const c = active ? 'var(--accent-violet)' : 'var(--text-muted)'
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="4" width="6" height="5" rx="1.5" stroke={c} strokeWidth="1.7" fill={active ? 'rgba(108,79,248,0.12)' : 'none'} />
      <rect x="15" y="3" width="6" height="5" rx="1.5" stroke={c} strokeWidth="1.7" fill={active ? 'rgba(108,79,248,0.12)' : 'none'} />
      <rect x="15" y="16" width="6" height="5" rx="1.5" stroke={c} strokeWidth="1.7" fill={active ? 'rgba(108,79,248,0.12)' : 'none'} />
      <path d="M9 6.5h3.5a2 2 0 0 1 2 2v9a2 2 0 0 0 2 2" stroke={c} strokeWidth="1.6" fill="none" strokeLinecap="round" opacity={active ? 0.9 : 0.6} />
      <path d="M14.5 5.5H18" stroke={c} strokeWidth="1.6" strokeLinecap="round" transform="translate(-3.5 0)" opacity="0" />
    </svg>
  )
}

function IconBell({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18 8A6 6 0 0 0 6 8C6 15 3 17 3 17H21S18 15 18 8"
        stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'}
        strokeWidth="1.8"
        strokeLinejoin="round"
        fill={active ? 'rgba(108,79,248,0.12)' : 'none'}
        className="transition-all duration-300"
      />
      <path d="M13.73 21C13.55 21.3 13.3 21.55 13 21.73C12.7 21.9 12.35 22 12 22C11.65 22 11.3 21.9 11 21.73C10.7 21.55 10.45 21.3 10.27 21"
        stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'}
        strokeWidth="1.8"
        strokeLinecap="round"
        className="transition-all duration-300"
      />
      {active && (
        <circle cx="18" cy="5" r="2.5" fill="var(--status-red)">
          <animate attributeName="r" values="2.5;3.2;2.5" dur="1.5s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="1;0.7;1" dur="1.5s" repeatCount="indefinite" />
        </circle>
      )}
    </svg>
  )
}

function IconSettings({ active }: { active: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"
      style={active ? { animation: 'spin-slow 8s linear infinite' } : {}}
    >
      <circle cx="12" cy="12" r="3"
        stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'}
        strokeWidth="1.8"
        fill={active ? 'rgba(108,79,248,0.2)' : 'none'}
        className="transition-all duration-300"
      />
      <path
        d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
        stroke={active ? 'var(--accent-violet)' : 'var(--text-muted)'}
        strokeWidth="1.6"
        fill={active ? 'rgba(108,79,248,0.06)' : 'none'}
        className="transition-all duration-300"
      />
    </svg>
  )
}

// ── Logo mark ─────────────────────────────────────────────────────────────────

function LogoMark() {
  return (
    <div className="w-9 h-9 shrink-0 relative flex items-center justify-center">
      <Image
        src="/frameragent.png"
        alt="Framer"
        width={36}
        height={36}
        className="object-contain"
        priority
      />
    </div>
  )
}

// ── Nav config ────────────────────────────────────────────────────────────────

const NAV = [
  { href: '/framer-agent',                  label: 'Home',           IconComp: IconHome     },
  { href: '/framer-agent/chat',             label: 'Ask Framer',     IconComp: IconChat     },
  { href: '/framer-agent/progress',         label: 'Syllabus',       IconComp: IconProgress },
  { href: '/framer-agent/knowledge-graph',  label: 'Knowledge Map',  IconComp: IconGraph    },
  { href: '/framer-agent/calendar',         label: 'Integrations',   IconComp: IconCalendar },
  { href: '/framer-agent/workflows',        label: 'Workflows',      IconComp: IconWorkflow },
  { href: '/framer-agent/notifications',    label: 'Alerts',         IconComp: IconBell     },
  { href: '/framer-agent/settings',         label: 'Preferences',    IconComp: IconSettings },
]

// ── Shell ─────────────────────────────────────────────────────────────────────

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { dark, toggle } = useTheme()

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-base)' }}>

      {/* ── Sidebar desktop ── */}
      <aside
        className="hidden md:flex flex-col w-16 lg:w-64 shrink-0 relative"
        style={{
          background: 'var(--bg-surface)',
          borderRight: '1px solid var(--border-subtle)',
          boxShadow: '1px 0 0 0 var(--border-subtle)',
        }}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 py-5 lg:px-5 shrink-0">
          <LogoMark />
          <div className="hidden lg:block overflow-hidden">
            <p className="text-sm font-bold tracking-tight" style={{ fontFamily: 'var(--font-display)', color: 'var(--text-primary)' }}>
              Framer
            </p>
            <p className="text-[10px] font-semibold tracking-widest uppercase"
              style={{ color: 'var(--accent-violet)', opacity: 0.8 }}>
              Study Agent
            </p>
          </div>
        </div>

        {/* Divider */}
        <div className="mx-4 mb-3 h-px" style={{ background: 'var(--border-subtle)' }} />

        {/* Nav label */}
        <p className="hidden lg:block text-[10px] font-semibold tracking-widest uppercase px-5 mb-2"
          style={{ color: 'var(--text-muted)' }}>
          Navigation
        </p>

        {/* Nav items */}
        <nav className="flex flex-col gap-0.5 px-2 lg:px-3 flex-1">
          {NAV.map(({ href, label, IconComp }) => {
            const active = pathname === href || (href !== '/framer-agent' && pathname.startsWith(href))
            return (
              <Link
                key={href}
                href={href}
                className="relative flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all group text-sm"
                style={{
                  background: active ? 'rgba(108,79,248,0.08)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                {/* Active pill */}
                {active && (
                  <span
                    className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r-full"
                    style={{ background: 'linear-gradient(to bottom, #6C4FF8, #3B7EF6)' }}
                  />
                )}
                <span className="shrink-0 transition-transform duration-200 group-hover:scale-110">
                  <IconComp active={active} />
                </span>
                <span className="hidden lg:block font-medium text-[13px] transition-colors duration-200"
                  style={{ color: active ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                  {label}
                </span>
                {/* Hover bg */}
                {!active && (
                  <span className="absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-200"
                    style={{ background: 'rgba(108,79,248,0.04)' }} />
                )}
              </Link>
            )
          })}
        </nav>

        {/* Bottom panel */}
        <div className="hidden lg:block px-3 pb-5 shrink-0">
          {/* Theme toggle */}
          <button
            onClick={toggle}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl mb-2 transition-all hover:opacity-80"
            style={{
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            {dark ? <Sun size={14} /> : <Moon size={14} />}
            <span className="text-[12px] font-medium">{dark ? 'Light mode' : 'Dark mode'}</span>
          </button>

          {/* Agent status */}
          <div className="rounded-xl p-3" style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
            <div className="flex items-center gap-2 mb-2">
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: '#10B981', animation: 'pulse-slow 2s ease-in-out infinite' }} />
              <p className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>Agent online</p>
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {['Calendar', 'Email'].map((s) => (
                <span key={s}
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-md"
                  style={{ background: 'rgba(108,79,248,0.1)', border: '1px solid rgba(108,79,248,0.18)', color: 'var(--accent-violet)' }}>
                  {s}
                </span>
              ))}
            </div>
          </div>
        </div>
      </aside>

      {/* ── Main ── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden" style={{ background: 'var(--bg-base)' }}>
        {/* Mobile header with theme toggle */}
        <div className="md:hidden flex items-center justify-between px-4 py-3 shrink-0"
          style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)' }}>
          <div className="flex items-center gap-2.5">
            <LogoMark />
            <span className="text-sm font-bold" style={{ fontFamily: 'var(--font-display)', color: 'var(--text-primary)' }}>Framer</span>
          </div>
          <button
            onClick={toggle}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-all hover:opacity-70"
            style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            {dark ? <Sun size={14} /> : <Moon size={14} />}
          </button>
        </div>

        <main className="flex-1 overflow-y-auto">
          {children}
        </main>

        {/* ── Mobile bottom nav ── */}
        <nav className="md:hidden flex shrink-0" style={{ background: 'var(--bg-surface)', borderTop: '1px solid var(--border-subtle)' }}>
          {NAV.filter(n => n.href !== '/framer-agent/knowledge-graph' && n.href !== '/framer-agent/calendar').map(({ href, label, IconComp }) => {
            const active = pathname === href || (href !== '/framer-agent' && pathname.startsWith(href))
            return (
              <Link
                key={href}
                href={href}
                className="flex-1 flex flex-col items-center gap-1 py-3 text-[9px] font-semibold tracking-wide uppercase transition-all"
                style={{ color: active ? 'var(--accent-violet)' : 'var(--text-muted)' }}
              >
                <IconComp active={active} />
                <span>{label}</span>
              </Link>
            )
          })}
        </nav>
      </div>
    </div>
  )
}
