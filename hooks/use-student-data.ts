'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createFrameditClient } from '@/lib/framedit-client'
import { fetchStudentContext } from '@/lib/framedit-api'
import type { StudentContext } from '@/lib/framedit-api'

const CACHE_KEY = 'framer_student_ctx'
const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes

interface CacheEntry {
  data: StudentContext
  accessToken: string
  ts: number
}

function readCache(): CacheEntry | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const entry: CacheEntry = JSON.parse(raw)
    if (Date.now() - entry.ts > CACHE_TTL_MS) {
      sessionStorage.removeItem(CACHE_KEY)
      return null
    }
    return entry
  } catch {
    return null
  }
}

function writeCache(data: StudentContext, accessToken: string) {
  try {
    const entry: CacheEntry = { data, accessToken, ts: Date.now() }
    sessionStorage.setItem(CACHE_KEY, JSON.stringify(entry))
  } catch {
    // sessionStorage might be full or unavailable — non-fatal
  }
}

interface UseStudentDataReturn {
  ctx: StudentContext | null
  loading: boolean
  error: string | null
  retry: () => void
  accessToken: string | null
}

export function useStudentData(): UseStudentDataReturn {
  const router = useRouter()
  const [ctx, setCtx] = useState<StudentContext | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  // Expose retry: passing force=true clears cache so data is re-fetched fresh
  const retry = useCallback(() => {
    try { sessionStorage.removeItem(CACHE_KEY) } catch { /* noop */ }
    setAttempt((n) => n + 1)
  }, [])

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError(null)

      try {
        const supabase = createFrameditClient()
        const {
          data: { session },
        } = await supabase.auth.getSession()

        if (!session) {
          router.replace('/login')
          return
        }

        const token = session.access_token
        setAccessToken(token)

        // Serve from sessionStorage cache when available (avoids re-fetch on every page nav)
        const cached = readCache()
        if (cached && cached.accessToken === token) {
          if (!cancelled) {
            setCtx(cached.data)
            setLoading(false)
          }
          return
        }

        const data = await fetchStudentContext(token)

        if (!cancelled) {
          if (data) {
            if (data.student && !data.student.fullName && data.student.name) {
              data.student.fullName = data.student.name
            }
            writeCache(data, token)
            setCtx(data)
          } else {
            setError('Could not load your student data. Check your connection and try again.')
          }
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Unknown error'
          if (msg.includes('Missing NEXT_PUBLIC_FRAMEDIT')) {
            setError('Framedit environment variables are not set. Add them in project settings.')
          } else {
            setError('Failed to connect to Framedit. Try again.')
          }
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [router, attempt])

  return { ctx, loading, error, retry, accessToken }
}
