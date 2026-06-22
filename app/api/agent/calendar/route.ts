import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'edge'

/**
 * POST /api/agent/calendar
 *
 * Creates Google Calendar events for a study plan.
 * Expects: { events: CalendarEvent[], accessToken: string }
 *
 * The accessToken here is a Google OAuth token — the client must have
 * already completed the Google OAuth flow and passed the token through.
 */

interface CalendarEvent {
  summary: string
  description?: string
  startTime: string   // ISO 8601
  endTime: string     // ISO 8601
  colorId?: string    // 1-11 per Google Calendar API
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  if (!body || !Array.isArray(body.events) || !body.accessToken) {
    return NextResponse.json({ error: 'Missing events or accessToken' }, { status: 400 })
  }

  const { events, accessToken } = body as { events: CalendarEvent[]; accessToken: string }
  const results: { summary: string; status: 'created' | 'error'; eventId?: string; error?: string }[] = []

  for (const event of events) {
    try {
      const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          summary: event.summary,
          description: event.description ?? '',
          start: { dateTime: event.startTime, timeZone: 'Asia/Dhaka' },
          end: { dateTime: event.endTime, timeZone: 'Asia/Dhaka' },
          colorId: event.colorId ?? '9',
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
        const errBody = await res.json().catch(() => ({}))
        results.push({ summary: event.summary, status: 'error', error: JSON.stringify(errBody) })
      } else {
        const data = await res.json()
        results.push({ summary: event.summary, status: 'created', eventId: data.id })
      }
    } catch (err) {
      results.push({ summary: event.summary, status: 'error', error: String(err) })
    }
  }

  const created = results.filter((r) => r.status === 'created').length
  return NextResponse.json({ results, created, total: events.length })
}
