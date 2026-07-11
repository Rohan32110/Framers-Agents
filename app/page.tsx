'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { createFrameditClient } from '@/lib/framedit-client'

/**
 * Landing page — professional, minimal, agentic. Dark by default.
 *
 * Logged-in users are routed straight to the app; logged-out users see the
 * marketing page. We render the page immediately (no blank flash) and redirect
 * in the background only if a session is found.
 */
export default function Landing() {
  const router = useRouter()
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    let alive = true
    async function checkSession() {
      try {
        const supabase = createFrameditClient()
        const { data: { session } } = await supabase.auth.getSession()
        if (alive && session) {
          router.replace('/framer-agent')
          return
        }
      } catch {
        /* show landing */
      }
      if (alive) setChecking(false)
    }
    checkSession()
    return () => { alive = false }
  }, [router])

  return (
    <div
      className="landing-page min-h-screen text-white antialiased"
      style={{
        background:
          'radial-gradient(1200px 600px at 50% -10%, rgba(79,142,247,0.18), transparent 60%), radial-gradient(900px 500px at 90% 10%, rgba(56,189,248,0.10), transparent 55%), #07090F',
        fontFamily: 'var(--font-sans, system-ui)',
      }}
    >
      <Nav />
      <Hero checking={checking} />
      <LogoStrip />
      <HowItWorks />
      <Capabilities />
      <AutonomousShowcase />
      <FinalCTA />
      <Footer />
    </div>
  )
}

// ── Nav ───────────────────────────────────────────────────────────────────────

function Nav() {
  return (
    <header className="sticky top-0 z-50 backdrop-blur-md" style={{ background: 'rgba(7,9,15,0.7)', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
      <div className="max-w-6xl mx-auto px-5 md:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Image src="/frameragent.png" alt="Framer" width={28} height={28} className="object-contain" />
          <span className="text-[15px] font-semibold tracking-tight">Framer</span>
          <span className="hidden sm:inline text-[10px] font-semibold uppercase tracking-[0.18em] px-2 py-0.5 rounded-full ml-1"
            style={{ color: '#7DD3FC', background: 'rgba(56,189,248,0.1)', border: '1px solid rgba(56,189,248,0.2)' }}>
            Study Agent
          </span>
        </div>
        <nav className="hidden md:flex items-center gap-8 text-[13px]" style={{ color: 'rgba(255,255,255,0.6)' }}>
          <a href="#how" className="hover:text-white transition-colors">How it works</a>
          <a href="#capabilities" className="hover:text-white transition-colors">Capabilities</a>
          <a href="#autonomous" className="hover:text-white transition-colors">Autonomous</a>
        </nav>
        <div className="flex items-center gap-2.5">
          <Link href="/login" className="text-[13px] font-medium px-3 py-1.5 rounded-lg transition-colors hover:bg-white/5"
            style={{ color: 'rgba(255,255,255,0.8)' }}>
            Log in
          </Link>
          <Link href="/signup" className="text-[13px] font-semibold px-4 py-1.5 rounded-lg transition-all hover:opacity-90"
            style={{ background: 'linear-gradient(135deg,#4F8EF7,#38BDF8)', color: '#06121F' }}>
            Get started
          </Link>
        </div>
      </div>
    </header>
  )
}

// ── Hero ──────────────────────────────────────────────────────────────────────

function Hero({ checking }: { checking: boolean }) {
  return (
    <section className="relative max-w-6xl mx-auto px-5 md:px-8 pt-20 md:pt-28 pb-16 text-center">
      {/* Status pill */}
      <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full mb-7"
        style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full rounded-full animate-ping" style={{ background: '#34D399', opacity: 0.6 }} />
          <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: '#10B981' }} />
        </span>
        <span className="text-[12px] font-medium" style={{ color: 'rgba(255,255,255,0.7)' }}>
          Your agent is online and watching your semester
        </span>
      </div>

      <h1 className="text-4xl md:text-6xl font-semibold leading-[1.05] tracking-tight max-w-4xl mx-auto"
        style={{ fontFamily: 'var(--font-display, system-ui)', letterSpacing: '-0.03em' }}>
        The academic agent that
        <span className="block mt-1" style={{ background: 'linear-gradient(135deg,#4F8EF7 0%,#38BDF8 60%,#A78BFA 100%)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>
          actually does the work
        </span>
      </h1>

      <p className="mt-6 text-base md:text-lg max-w-2xl mx-auto leading-relaxed" style={{ color: 'rgba(255,255,255,0.6)' }}>
        Framer reads your real syllabus, exams, and progress — then plans your study,
        tracks what you finish, pushes blocks to your calendar, and nudges you before
        you fall behind. Not a chatbot. An agent with hands.
      </p>

      <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3">
        <Link href="/signup" className="w-full sm:w-auto text-sm font-semibold px-6 py-3 rounded-xl transition-all hover:opacity-90"
          style={{ background: 'linear-gradient(135deg,#4F8EF7,#38BDF8)', color: '#06121F' }}>
          {checking ? 'Get started' : 'Start free — it knows your courses'}
        </Link>
        <a href="#how" className="w-full sm:w-auto text-sm font-medium px-6 py-3 rounded-xl transition-all hover:bg-white/5"
          style={{ border: '1px solid rgba(255,255,255,0.12)', color: 'rgba(255,255,255,0.85)' }}>
          See how it works
        </a>
      </div>

      {/* Hero visual — the live agent loop */}
      <div className="mt-16 max-w-3xl mx-auto">
        <AgentLoopVisual />
      </div>
    </section>
  )
}

/** A minimal, animated representation of the perceive→reason→act loop. */
function AgentLoopVisual() {
  const steps = [
    { k: 'Perceive', d: 'Reads syllabus, exams & progress', c: '#38BDF8' },
    { k: 'Reason', d: 'Finds what is urgent right now', c: '#A78BFA' },
    { k: 'Act', d: 'Plans, schedules, marks, reminds', c: '#34D399' },
    { k: 'Reflect', d: 'Checks its own plan & corrects', c: '#FBBF24' },
  ]
  return (
    <div className="rounded-2xl p-5 md:p-7 relative overflow-hidden"
      style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.08)', boxShadow: '0 30px 80px -40px rgba(79,142,247,0.5)' }}>
      <div className="absolute inset-0 pointer-events-none"
        style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.05) 1px, transparent 0)', backgroundSize: '20px 20px', opacity: 0.5 }} />
      <div className="relative grid grid-cols-2 md:grid-cols-4 gap-3">
        {steps.map((s, i) => (
          <div key={s.k} className="rounded-xl p-4 text-left relative"
            style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
            <div className="flex items-center gap-2 mb-2">
              <span className="h-2 w-2 rounded-full" style={{ background: s.c }} />
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: s.c }}>{s.k}</span>
            </div>
            <p className="text-[12px] leading-snug" style={{ color: 'rgba(255,255,255,0.6)' }}>{s.d}</p>
            {i < steps.length - 1 && (
              <span className="hidden md:block absolute -right-2 top-1/2 -translate-y-1/2 text-white/25">→</span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Logo / trust strip ──────────────────────────────────────────────────────────

function LogoStrip() {
  return (
    <section className="max-w-6xl mx-auto px-5 md:px-8 py-8">
      <p className="text-center text-[11px] font-semibold uppercase tracking-[0.2em] mb-5" style={{ color: 'rgba(255,255,255,0.35)' }}>
        Built on a multi-model agent core
      </p>
      <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-[13px] font-mono" style={{ color: 'rgba(255,255,255,0.45)' }}>
        {['llama-3.3-70b', 'auto-fallback', 'tool-calling', 'reflection', 'autonomous cron'].map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
    </section>
  )
}

// ── How it works ────────────────────────────────────────────────────────────────

function HowItWorks() {
  const items = [
    { n: '01', t: 'Connect once', d: 'Sign in with your university account. Framer pulls your real courses, syllabus topics, and exam calendar — no manual setup.' },
    { n: '02', t: 'It builds your plan', d: 'The agent ranks courses by exam urgency and weak progress, then lays out time-blocked study sessions that fit your day.' },
    { n: '03', t: 'It acts on its own', d: 'Pushes blocks to Google Calendar, emails a morning briefing, marks topics done as you finish, and nudges you before a crunch.' },
  ]
  return (
    <section id="how" className="max-w-6xl mx-auto px-5 md:px-8 py-20 md:py-28">
      <SectionHeading eyebrow="How it works" title="From your real data to real action — automatically." />
      <div className="grid md:grid-cols-3 gap-5 mt-12">
        {items.map((it) => (
          <div key={it.n} className="rounded-2xl p-6 transition-all hover:-translate-y-1"
            style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <span className="text-[13px] font-mono font-semibold" style={{ color: '#38BDF8' }}>{it.n}</span>
            <h3 className="text-lg font-semibold mt-3 mb-2 tracking-tight">{it.t}</h3>
            <p className="text-[14px] leading-relaxed" style={{ color: 'rgba(255,255,255,0.55)' }}>{it.d}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

// ── Capabilities grid ───────────────────────────────────────────────────────────

function Capabilities() {
  const caps = [
    { t: 'Smart study scheduler', d: 'Time-blocked plans ranked by exam urgency and weakest progress.', c: '#38BDF8' },
    { t: 'Syllabus memory', d: 'Mark topics complete by chatting. Your progress updates everywhere.', c: '#34D399' },
    { t: 'Calendar automation', d: 'Today’s plan pushed to Google Calendar with reminders, hands-free.', c: '#4F8EF7' },
    { t: 'Risk watchdog', d: 'Spots an exam in 2 days on a course at 15% — and warns you first.', c: '#F87171' },
    { t: 'Morning briefing', d: 'A daily email and in-app brief: what’s due, what to study, what’s next.', c: '#FBBF24' },
    { t: 'Personal memory', d: 'Remembers your weak topics and preferences to tailor every session.', c: '#A78BFA' },
  ]
  return (
    <section id="capabilities" className="max-w-6xl mx-auto px-5 md:px-8 py-20 md:py-28">
      <SectionHeading eyebrow="Capabilities" title="Everything a great study partner would do — without being asked." />
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-12">
        {caps.map((c) => (
          <div key={c.t} className="rounded-2xl p-6 transition-all hover:-translate-y-1"
            style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-4"
              style={{ background: `${c.c}1A`, border: `1px solid ${c.c}40` }}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.c }} />
            </div>
            <h3 className="text-[15px] font-semibold mb-1.5 tracking-tight">{c.t}</h3>
            <p className="text-[13.5px] leading-relaxed" style={{ color: 'rgba(255,255,255,0.55)' }}>{c.d}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

// ── Autonomous showcase ─────────────────────────────────────────────────────────

function AutonomousShowcase() {
  return (
    <section id="autonomous" className="max-w-6xl mx-auto px-5 md:px-8 py-20 md:py-28">
      <div className="rounded-3xl p-8 md:p-14 relative overflow-hidden"
        style={{ background: 'linear-gradient(135deg, rgba(79,142,247,0.10), rgba(56,189,248,0.05))', border: '1px solid rgba(79,142,247,0.18)' }}>
        <div className="absolute inset-0 pointer-events-none"
          style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.05) 1px, transparent 0)', backgroundSize: '22px 22px', opacity: 0.4 }} />
        <div className="relative grid md:grid-cols-2 gap-10 items-center">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color: '#7DD3FC' }}>Runs without you</span>
            <h2 className="text-2xl md:text-4xl font-semibold mt-3 leading-tight tracking-tight" style={{ fontFamily: 'var(--font-display, system-ui)', letterSpacing: '-0.02em' }}>
              A watchdog that decides on its own when to act.
            </h2>
            <p className="mt-4 text-[15px] leading-relaxed" style={{ color: 'rgba(255,255,255,0.6)' }}>
              Every day, the agent quietly checks your schedule. If something is genuinely
              urgent — and only then — it reaches out. The decision is the model’s, not a
              hardcoded rule. No spam, no noise. Just the right nudge at the right moment.
            </p>
          </div>
          <div className="rounded-2xl p-5 font-mono text-[12.5px] leading-relaxed"
            style={{ background: 'rgba(7,9,15,0.6)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <p style={{ color: '#5A6270' }}>{'// watchdog · 06:00'}</p>
            <p><span style={{ color: '#38BDF8' }}>perceive</span> → 3 exams within 7 days</p>
            <p><span style={{ color: '#A78BFA' }}>reason</span>  → CN exam in 2d, course at 18%</p>
            <p><span style={{ color: '#34D399' }}>act</span>     → sent reminder · added 2 blocks</p>
            <p className="mt-2" style={{ color: '#5A6270' }}>{'// logged · once per day · no duplicates'}</p>
          </div>
        </div>
      </div>
    </section>
  )
}

// ── Final CTA ───────────────────────────────────────────────────────────────────

function FinalCTA() {
  return (
    <section className="max-w-6xl mx-auto px-5 md:px-8 py-20 md:py-28 text-center">
      <h2 className="text-3xl md:text-5xl font-semibold tracking-tight max-w-2xl mx-auto leading-[1.1]"
        style={{ fontFamily: 'var(--font-display, system-ui)', letterSpacing: '-0.03em' }}>
        Stop managing your semester.
        <span className="block" style={{ color: 'rgba(255,255,255,0.5)' }}>Let the agent do it.</span>
      </h2>
      <Link href="/signup" className="inline-block mt-9 text-sm font-semibold px-7 py-3.5 rounded-xl transition-all hover:opacity-90"
        style={{ background: 'linear-gradient(135deg,#4F8EF7,#38BDF8)', color: '#06121F' }}>
        Get started free
      </Link>
      <p className="mt-4 text-[12.5px]" style={{ color: 'rgba(255,255,255,0.4)' }}>
        Connects to your university account · No credit card
      </p>
    </section>
  )
}

// ── Footer ──────────────────────────────────────────────────────────────────────

function Footer() {
  return (
    <footer style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
      <div className="max-w-6xl mx-auto px-5 md:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <Image src="/frameragent.png" alt="Framer" width={22} height={22} className="object-contain" />
          <span className="text-[13px] font-semibold">Framer</span>
          <span className="text-[12px]" style={{ color: 'rgba(255,255,255,0.4)' }}>· your academic agent</span>
        </div>
        <div className="flex items-center gap-6 text-[12.5px]" style={{ color: 'rgba(255,255,255,0.45)' }}>
          <Link href="/login" className="hover:text-white transition-colors">Log in</Link>
          <Link href="/signup" className="hover:text-white transition-colors">Sign up</Link>
        </div>
      </div>
    </footer>
  )
}

// ── Shared ──────────────────────────────────────────────────────────────────────

function SectionHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="text-center max-w-2xl mx-auto">
      <span className="text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color: '#7DD3FC' }}>{eyebrow}</span>
      <h2 className="text-2xl md:text-4xl font-semibold mt-3 tracking-tight leading-tight"
        style={{ fontFamily: 'var(--font-display, system-ui)', letterSpacing: '-0.02em' }}>
        {title}
      </h2>
    </div>
  )
}
