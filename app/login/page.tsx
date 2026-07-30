'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeftIcon, EyeIcon, EyeOffIcon } from 'lucide-react'
import { BrandLogo } from '@/components/brand-logo'
import { createFrameditClient } from '@/lib/framedit-client'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const supabase = createFrameditClient()
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setLoading(false)
    if (error) {
      setError(error.message)
    } else {
      router.push('/framer-agent')
      router.refresh()
    }
  }

  return (
    // `auth-page` opts this route out of the global light-theme text/input
    // overrides in globals.css so the dark palette below actually applies.
    <div
      className="auth-page min-h-svh w-full text-white antialiased lg:h-svh lg:overflow-hidden"
      style={{
        background:
          'radial-gradient(1000px 620px at 78% 8%, rgba(34,167,240,0.14), transparent 62%), radial-gradient(700px 460px at 18% 92%, rgba(79,142,247,0.09), transparent 62%), #060B15',
      }}
    >
      <div className="mx-auto grid h-full max-w-360 grid-cols-1 gap-6 p-4 sm:p-5 lg:grid-cols-2 lg:p-6">
        <ShowcasePanel />

        <div className="relative flex min-h-0 flex-col">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-[12.5px] font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white"
            >
              <ArrowLeftIcon className="size-3.5" />
              Back
            </Link>
          </div>

          <div className="flex flex-1 items-center justify-center py-8">
            <div className="w-full max-w-88">
              {/* Brand */}
              <div className="flex items-center justify-center gap-2">
                <BrandLogo size={22} priority />
                <span className="text-[13.5px] font-semibold tracking-tight text-white">
                  FramedIt
                </span>
              </div>

              <h1 className="mt-5 text-center text-[26px] font-bold leading-tight tracking-tight text-white sm:text-[28px]">
                Welcome back
              </h1>
              <p className="mt-1.5 text-center text-[13px] text-white/55">
                Pick up right where you left off
              </p>

              <form onSubmit={handleLogin} className="mt-6 flex flex-col gap-3.5">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="email"
                    className="text-[10px] font-semibold uppercase tracking-[0.13em] text-white/50"
                  >
                    Username or Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your username or email"
                    className="w-full rounded-xl border px-3.5 py-2.5 text-[13.5px] transition-colors"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <label
                      htmlFor="password"
                      className="text-[10px] font-semibold uppercase tracking-[0.13em] text-white/50"
                    >
                      Password
                    </label>
                    <a
                      href="https://www.framedit.tech/forgot-password"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11.5px] font-medium text-[#4FB8F7] transition-colors hover:text-[#8FD6FB]"
                    >
                      Forgot Password?
                    </a>
                  </div>
                  <div className="relative">
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border py-2.5 pl-3.5 pr-10 text-[13.5px] transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-white/40 transition-colors hover:text-white/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22A7F0]/40"
                    >
                      {showPassword ? (
                        <EyeOffIcon className="size-4" />
                      ) : (
                        <EyeIcon className="size-4" />
                      )}
                    </button>
                  </div>
                </div>

                {error && (
                  <p
                    role="alert"
                    className="rounded-lg border border-red-400/25 bg-red-400/10 px-3.5 py-2.5 text-[12.5px] text-red-300"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-1 w-full rounded-xl py-2.5 text-[14px] font-semibold text-[#04131F] transition-all hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  style={{
                    background: 'linear-gradient(180deg,#4FBAF9,#1E9FEF)',
                    boxShadow: '0 12px 28px -14px rgba(34,167,240,0.8)',
                  }}
                >
                  {loading ? 'Logging in…' : 'Log In'}
                </button>
              </form>

              <p className="mt-5 text-center text-[12.5px] text-white/50">
                New to FramedIt?{' '}
                <a
                  href="https://www.framedit.tech"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#4FB8F7] transition-colors hover:text-[#8FD6FB]"
                >
                  Learn more
                </a>
              </p>

              <div className="mt-5 flex items-center justify-center gap-2.5 text-[11.5px] text-white/35">
                <a
                  href="https://www.framedit.tech/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-white/70"
                >
                  Privacy Policy
                </a>
                <span aria-hidden="true">·</span>
                <a
                  href="https://www.framedit.tech/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="transition-colors hover:text-white/70"
                >
                  Terms of Service
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * Left-hand brand showcase. Hidden below `lg` so small screens get the form
 * full-width instead of a squeezed two-column layout.
 */
function ShowcasePanel() {
  return (
    <div
      className="relative hidden min-h-0 overflow-hidden rounded-3xl lg:flex lg:flex-col"
      style={{
        background: 'linear-gradient(160deg,#101D31 0%,#0A1220 55%,#070C16 100%)',
        border: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      <div className="relative flex min-h-0 flex-1 items-center p-6">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.06) 1px, transparent 0)',
            backgroundSize: '22px 22px',
            opacity: 0.6,
          }}
        />
        <div
          className="relative w-full overflow-hidden rounded-2xl p-4"
          style={{
            background: 'rgba(255,255,255,0.045)',
            border: '1px solid rgba(255,255,255,0.1)',
            boxShadow: '0 30px 70px -45px rgba(34,167,240,0.8)',
          }}
        >
          <div className="flex items-center gap-1.5">
            {['#F87171', '#FBBF24', '#34D399'].map((c) => (
              <span key={c} className="size-2 rounded-full" style={{ background: c }} />
            ))}
            <span className="ml-2.5 font-mono text-[10.5px] text-white/40">framer-agent</span>
          </div>

          <p className="mt-4 text-[11.5px] text-white/50">Good morning</p>
          <p className="text-[15px] font-semibold tracking-tight text-white">
            Here is today&apos;s plan
          </p>

          <div className="mt-3.5 grid grid-cols-2 gap-2.5">
            {[
              { t: 'Syllabus', d: '4 topics queued', c: '#38BDF8' },
              { t: 'Calendar', d: '2 blocks pushed', c: '#4F8EF7' },
              { t: 'Quiz', d: 'CN · chapter 3', c: '#A78BFA' },
              { t: 'Alerts', d: 'Exam in 2 days', c: '#FBBF24' },
            ].map((s) => (
              <div
                key={s.t}
                className="rounded-lg p-3"
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.09)',
                }}
              >
                <div className="flex items-center gap-1.5">
                  <span className="size-1.5 rounded-full" style={{ background: s.c }} />
                  <span className="text-[11.5px] font-semibold tracking-tight text-white/90">
                    {s.t}
                  </span>
                </div>
                <p className="mt-1 text-[10.5px] text-white/45">{s.d}</p>
              </div>
            ))}
          </div>

          <div
            className="mt-3.5 rounded-lg p-3 font-mono text-[10.5px] leading-relaxed"
            style={{
              background: 'rgba(4,8,16,0.55)',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <p className="text-white/30">{'// watchdog · 06:00'}</p>
            <p>
              <span style={{ color: '#38BDF8' }}>perceive</span>{' '}
              <span className="text-white/60">→ 3 exams within 7 days</span>
            </p>
            <p>
              <span style={{ color: '#34D399' }}>act</span>
              <span className="text-white/60">{'      → scheduled 2 study blocks'}</span>
            </p>
          </div>
        </div>
      </div>

      <div className="relative shrink-0 px-7 pb-8">
        <div className="flex items-center gap-2">
          <BrandLogo size={24} />
          <span className="text-[14px] font-bold tracking-tight text-white">FramedIt</span>
        </div>
        <h2 className="mt-3.5 text-[22px] font-bold leading-snug tracking-tight text-white xl:text-[25px]">
          Less to worry about, more to focus on.
        </h2>
        <p className="mt-2 text-[13px] leading-relaxed text-white/50">
          Your syllabus, notes, past papers, schedules and progress — organized.
        </p>
      </div>
    </div>
  )
}
