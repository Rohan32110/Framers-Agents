'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, MessageSquare, BarChart2, Settings, Network, Calendar } from 'lucide-react'

const NAV = [
  { href: '/framer-agent', label: 'Home', Icon: Home },
  { href: '/framer-agent/chat', label: 'Chat', Icon: MessageSquare },
  { href: '/framer-agent/progress', label: 'Progress', Icon: BarChart2 },
  { href: '/framer-agent/knowledge-graph', label: 'Knowledge Graph', Icon: Network },
  { href: '/framer-agent/calendar', label: 'Calendar', Icon: Calendar },
  { href: '/framer-agent/settings', label: 'Settings', Icon: Settings },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <div className="flex h-screen bg-background text-foreground overflow-hidden">
      {/* Sidebar — desktop */}
      <aside className="hidden md:flex flex-col w-16 lg:w-60 border-r border-border bg-white shrink-0 py-5 px-2 lg:px-3 gap-0.5">
        {/* Logo */}
        <div className="flex items-center gap-3 px-3 mb-7">
          <div className="w-8 h-8 rounded-xl bg-primary flex items-center justify-center shrink-0">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M7 1L1 4.5L7 8L13 4.5L7 1Z" fill="white"/>
              <path d="M1 9.5L7 13L13 9.5" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M1 7L7 10.5L13 7" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <span className="hidden lg:block text-sm font-semibold text-foreground tracking-tight">Framer</span>
        </div>

        <nav className="flex flex-col gap-0.5">
          {NAV.map(({ href, label, Icon }) => {
            const active = pathname === href || (href !== '/framer-agent' && pathname.startsWith(href))
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all group text-sm ${
                  active
                    ? 'bg-primary/8 text-primary font-medium'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                }`}
              >
                <Icon
                  size={16}
                  className={`shrink-0 ${active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground'}`}
                />
                <span className="hidden lg:block">{label}</span>
              </Link>
            )
          })}
        </nav>

        {/* Google integrations badge */}
        <div className="hidden lg:block mt-auto mx-3 rounded-xl border border-border bg-muted/50 p-3">
          <p className="text-xs font-medium text-foreground mb-2">Connected</p>
          <div className="flex flex-wrap gap-1.5">
            {['Calendar', 'Drive', 'Gmail'].map((app) => (
              <span key={app} className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-white border border-border text-muted-foreground">
                G {app}
              </span>
            ))}
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-background">
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>

        {/* Bottom nav — mobile */}
        <nav className="md:hidden flex border-t border-border bg-white shrink-0">
          {NAV.filter(n => n.href !== '/framer-agent/knowledge-graph' && n.href !== '/framer-agent/calendar').map(({ href, label, Icon }) => {
            const active = pathname === href || (href !== '/framer-agent' && pathname.startsWith(href))
            return (
              <Link
                key={href}
                href={href}
                className={`flex-1 flex flex-col items-center gap-1 py-3 text-[10px] font-medium transition-colors ${
                  active ? 'text-primary' : 'text-muted-foreground'
                }`}
              >
                <Icon size={18} />
                <span>{label}</span>
              </Link>
            )
          })}
        </nav>
      </div>
    </div>
  )
}
