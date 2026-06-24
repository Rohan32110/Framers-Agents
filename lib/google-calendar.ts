/**
 * Shared Google Calendar helpers used by both the interactive push
 * (/api/agent/calendar) and the nightly sync cron (/api/cron/calendar-sync).
 */

export interface GoogleTokens {
  access_token: string
  refresh_token?: string
  expires_at?: number
  scope?: string
  google_email?: string
}

const TIME_ZONE = 'Asia/Dhaka'

/**
 * Return a valid access token, refreshing via the refresh token when the
 * current one is missing or within 60s of expiry. Throws if no usable token.
 *
 * Returns the (possibly new) token plus the new expiry so callers can persist it.
 */
export async function ensureGoogleAccessToken(
  tokens: GoogleTokens
): Promise<{ accessToken: string; refreshed: boolean; expiresAt?: number }> {
  if (tokens.access_token && tokens.expires_at && tokens.expires_at > Date.now() + 60_000) {
    return { accessToken: tokens.access_token, refreshed: false, expiresAt: tokens.expires_at }
  }

  if (!tokens.refresh_token) {
    // No refresh token — fall back to the existing access token if present.
    if (tokens.access_token) {
      return { accessToken: tokens.access_token, refreshed: false, expiresAt: tokens.expires_at }
    }
    throw new Error('No refresh token available')
  }

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: tokens.refresh_token,
      grant_type: 'refresh_token',
    }),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Token refresh failed: ${detail}`)
  }
  const data = await res.json()
  if (!data.access_token) throw new Error('No access_token in refresh response')

  return {
    accessToken: data.access_token as string,
    refreshed: true,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  }
}

export interface CalendarEventInput {
  summary: string
  description?: string
  startDateTime: string // ISO 8601
  endDateTime: string // ISO 8601
  colorId?: string // 1-11 per Google Calendar API
}

/** Create a single event on the user's primary calendar. Throws on non-OK. */
export async function createCalendarEvent(
  accessToken: string,
  event: CalendarEventInput
): Promise<{ id: string }> {
  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: event.summary,
      description: event.description ?? '',
      start: { dateTime: event.startDateTime, timeZone: TIME_ZONE },
      end: { dateTime: event.endDateTime, timeZone: TIME_ZONE },
      colorId: event.colorId ?? '9',
      source: { title: 'Framer Agent', url: 'https://framer-agent.vercel.app' },
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'popup', minutes: 30 },
          { method: 'email', minutes: 60 },
        ],
      },
    }),
  })
  if (!res.ok) {
    const err = await res.text().catch(() => '')
    throw new Error(`Calendar API error: ${err}`)
  }
  return res.json()
}
