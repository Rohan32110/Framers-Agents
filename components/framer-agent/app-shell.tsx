'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, MessageSquare, BarChart2, Settings } from 'lucide-react'

const NAV = [
  { href: '/framer-agent', label: 'Home', Icon: Home },
  { href: '/framer-agent/chat', label: 'Chat', Icon: MessageSquare },
  { href: '/framer-agent/progress', label: 'Progress', Icon: BarChart2 },
  { href: '/framer-agent/settings', label: 'Settings', Icon: Settings },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()

  return (
    <div className="flex h-screen bg-[#0A0A0F] text-white overflow-hidden">
      {/* Sidebar — desktop */}
      <aside className="hidden md:flex flex-col w-16 lg:w-56 border-r border-white/5 shrink-0 py-5 px-2 lg:px-3 gap-1">
        {/* Logo */}
        <div className="flex items-center gap-2.5 px-2 mb-6">
          <div className="w-8 h-8 rounded-lg bg-[#6C63FF] flex items-center justify-center shrink-0">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M7 1L1 4.5L7 8L13 4.5L7 1Z" fill="white"/>
              <path d="M1 9.5L7 13L13 9.5" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M1 7L7 10.5L13 7" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <span className="hidden lg:block text-sm font-semibold text-white">Framer</span>
        </div>

        {NAV.map(({ href, label, Icon }) => {
          const active = pathname === href || (href !== '/framer-agent' && pathname.startsWith(href))
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 px-2 py-2 rounded-lg transition-colors group ${
                active
                  ? 'bg-[#6C63FF]/15 text-[#6C63FF]'
                  : 'text-[#8B8BA0] hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className="w-4.5 h-4.5 shrink-0" size={18} />
              <span className="hidden lg:block text-sm font-medium">{label}</span>
            </Link>
          )
        })}
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>

        {/* Bottom nav — mobile */}
        <nav className="md:hidden flex border-t border-white/5 bg-[#0A0A0F] shrink-0">
          {NAV.map(({ href, label, Icon }) => {
            const active = pathname === href || (href !== '/framer-agent' && pathname.startsWith(href))
            return (
              <Link
                key={href}
                href={href}
                className={`flex-1 flex flex-col items-center gap-1 py-3 text-xs transition-colors ${
                  active ? 'text-[#6C63FF]' : 'text-[#8B8BA0]'
                }`}
              >
                <Icon size={20} />
                <span>{label}</span>
              </Link>
            )
          })}
        </nav>
      </div>
    </div>
  )
}
