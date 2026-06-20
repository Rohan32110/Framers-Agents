'use client'

import { useEffect, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createFrameditClient } from '@/lib/framedit-client'
import { fetchStudentContext } from '@/lib/framedit-api'
import type { StudentContext } from '@/lib/framedit-api'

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

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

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

        console.log('[v0] Session exists:', session.user.email)
        console.log('[v0] Calling fetchStudentContext...')
        setAccessToken(session.access_token)
        const data = await fetchStudentContext(session.access_token)

        if (!cancelled) {
          if (data) {
            // Normalise: support APIs that return either name or fullName
            if (data.student && !data.student.fullName && data.student.name) {
              data.student.fullName = data.student.name
            }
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
