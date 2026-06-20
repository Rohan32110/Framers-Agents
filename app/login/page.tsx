'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createFrameditClient } from '@/lib/framedit-client'

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const supabase = createFrameditClient()

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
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
    <div className="flex min-h-screen items-center justify-center bg-white px-6">
      <div className="w-full max-w-sm flex flex-col gap-7">
        {/* Logo */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#6C63FF] flex items-center justify-center shrink-0">
            <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
            </svg>
          </div>
          <div>
            <p className="text-[15px] font-semibold text-[#0A0A0F] leading-tight">Framer Agent</p>
            <p className="text-[12px] text-[#6B6B7A] leading-tight">by Framedit</p>
          </div>
        </div>

        <div>
          <h2 className="text-xl font-semibold text-[#0A0A0F] mb-1">Welcome back</h2>
          <p className="text-sm text-[#6B6B7A]">Sign in with your Framedit account</p>
        </div>

        {/* Form */}
        <form onSubmit={handleLogin} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="email" className="text-sm font-medium text-[#0A0A0F]">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@iiuc.ac.bd"
              className="w-full border border-[#E8E8EC] rounded-lg px-3 py-2.5 text-sm text-[#0A0A0F] placeholder:text-[#A0A0B0] focus:outline-none focus:ring-2 focus:ring-[#6C63FF] focus:border-transparent transition-colors"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="password" className="text-sm font-medium text-[#0A0A0F]">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full border border-[#E8E8EC] rounded-lg px-3 py-2.5 text-sm text-[#0A0A0F] placeholder:text-[#A0A0B0] focus:outline-none focus:ring-2 focus:ring-[#6C63FF] focus:border-transparent transition-colors"
            />
          </div>

          {error && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#6C63FF] hover:bg-[#5A52E0] disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-sm rounded-lg py-2.5 transition-colors"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="text-center text-sm text-[#6B6B7A]">
          No account?{' '}
          <Link href="/signup" className="text-[#6C63FF] hover:text-[#5A52E0] font-medium transition-colors">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  )
}
