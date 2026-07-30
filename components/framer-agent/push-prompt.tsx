'use client'

import { useState } from 'react'

interface PushPromptProps {
  onSubscribed: () => void
  /** Framedit Supabase access token — required so the subscription saves. */
  accessToken?: string | null
}

export function PushPrompt({ onSubscribed, accessToken }: PushPromptProps) {
  const [dismissed, setDismissed] = useState(false)
  const [loading, setLoading] = useState(false)

  if (dismissed) return null

  const handleEnable = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setDismissed(true)
      return
    }

    setLoading(true)
    try {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setDismissed(true)
        return
      }

      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(
          process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ''
        ),
      })

      const resp = await fetch('/api/agent/push-subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      })

      if (!resp.ok) {
        console.error('[PushPrompt] Subscribe failed:', resp.status, await resp.text())
        // Still dismiss — user granted browser permission. Server can retry on next load.
      } else {
        onSubscribed()
      }
      setDismissed(true)
    } catch (err) {
      console.error('[PushPrompt] Subscribe error:', err)
      setDismissed(true)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="flex items-center gap-3 rounded-xl px-4 py-3"
      style={{ background: 'var(--card)', border: '1px solid var(--border)', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}
    >
      <div className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center" style={{ background: 'var(--border)' }}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ color: 'var(--accent-sky)' }}>
          <path d="M8 1a5.5 5.5 0 0 1 5.5 5.5c0 2.5.5 3.5 1 4.5H1.5c.5-1 1-2 1-4.5A5.5 5.5 0 0 1 8 1zM6 11.5a2 2 0 0 0 4 0" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold" style={{ color: 'var(--foreground)' }}>Enable notifications</p>
        <p className="text-xs" style={{ color: 'var(--muted-foreground)' }}>Get exam alerts and daily briefings</p>
      </div>
      <div className="flex gap-2 shrink-0 items-center">
        <button
          onClick={() => setDismissed(true)}
          className="text-xs transition-colors px-2 py-1"
          style={{ color: 'var(--muted-foreground)' }}
          aria-label="Dismiss notification prompt"
        >
          Later
        </button>
        <button
          onClick={handleEnable}
          disabled={loading}
          className="text-xs font-semibold px-3 py-1.5 rounded-lg transition-opacity hover:opacity-90 disabled:opacity-50 text-white"
          style={{ background: 'linear-gradient(135deg,var(--accent-sky),var(--accent-sky))' }}
        >
          {loading ? '...' : 'Enable'}
        </button>
      </div>
    </div>
  )
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length))
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}
