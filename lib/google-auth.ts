'use client'

import { useState, useEffect } from 'react'

// Shared Google Identity Services popup (code flow) hook.
// Used by the Integrations page and the Workflows canvas so the connect
// behavior lives in one place.

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ''
const SCOPES = 'https://www.googleapis.com/auth/calendar openid email'
const GIS_SRC = 'https://accounts.google.com/gsi/client'

interface CodeClient { requestCode: () => void }
interface CodeResponse { code?: string; error?: string }
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initCodeClient: (config: {
            client_id: string
            scope: string
            ux_mode: 'popup'
            access_type?: 'offline' | 'online'
            prompt?: string
            callback: (r: CodeResponse) => void
          }) => CodeClient
        }
      }
    }
  }
}

function loadGis(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve()
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`)
    if (existing) {
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error('GIS load failed')))
      return
    }
    const s = document.createElement('script')
    s.src = GIS_SRC
    s.async = true
    s.defer = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('GIS load failed'))
    document.head.appendChild(s)
  })
}

export function useGoogleAuth(supabaseToken: string | null, onConnected?: () => void) {
  const [token, setToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    const saved = sessionStorage.getItem('google_calendar_token')
    if (saved) setToken(saved)
  }, [])

  async function connect() {
    if (!GOOGLE_CLIENT_ID) { alert('NEXT_PUBLIC_GOOGLE_CLIENT_ID is not configured.'); return }
    if (!supabaseToken) { alert('Still loading your account — try again.'); return }
    setLoading(true)
    try {
      await loadGis()
      const codeClient = window.google!.accounts.oauth2.initCodeClient({
        client_id: GOOGLE_CLIENT_ID, scope: SCOPES, ux_mode: 'popup',
        access_type: 'offline', prompt: 'consent',
        callback: async (response) => {
          if (!response.code) { setLoading(false); return }
          try {
            const res = await fetch('/api/auth/google/exchange', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${supabaseToken}` },
              body: JSON.stringify({ code: response.code }),
            })
            const data = await res.json()
            if (!res.ok || !data.access_token) throw new Error(data.detail || data.error || 'Could not connect Google Calendar')
            setToken(data.access_token)
            sessionStorage.setItem('google_calendar_token', data.access_token)
            onConnected?.()
          } catch (err) {
            alert(err instanceof Error ? err.message : 'Google connection failed')
          } finally {
            setLoading(false)
          }
        },
      })
      codeClient.requestCode()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to start Google sign-in')
      setLoading(false)
    }
  }

  function disconnect() {
    setToken(null)
    sessionStorage.removeItem('google_calendar_token')
  }

  return { token, loading, connect, disconnect }
}
