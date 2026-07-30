import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { studySettings } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import {
  ensureGoogleAccessToken,
  createCalendarEvent,
  type GoogleTokens,
} from '@/lib/google-calendar'
import { userIdFromBearer } from '@/lib/cron-auth'

/**
 * POST /api/agent/calendar
 *
 * Creates Google Calendar events for the user's study plan / exams.
 *
 * Auth: the Supabase JWT (Authorization: Bearer …). The Google tokens are
 * resolved SERVER-SIDE from framer_study_settings.google_tokens and refreshed
 * automatically when expired — so a push works regardless of how long ago the
 * user connected Google (the old client-held access token expired after ~1h).
 *
 * Body: { events: CalendarEvent[] }
 */

export const runtime = 'nodejs'

interface CalendarEvent {
  summary: string
  description?: string
  startTime: string // ISO 8601
  endTime: string // ISO 8601
  colorId?: string // 1-11 per Google Calendar API
}

export async function POST(req: Request) {
  // Verify the JWT signature — the resolved user id gates access to this user's
  // stored Google tokens, so a forged `sub` must never be trusted.
  const userId = await userIdFromBearer(req.headers.get('Authorization'))
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => null)
  if (!body || !Array.isArray(body.events)) {
    return NextResponse.json({ error: 'Missing events' }, { status: 400 })
  }
  const events = body.events as CalendarEvent[]
  const clientToken = typeof body.clientToken === 'string' ? body.clientToken : null

  // Resolve Google tokens for this user.
  const rows = await db
    .select({ googleTokens: studySettings.googleTokens })
    .from(studySettings)
    .where(eq(studySettings.framEditUserId, userId))
    .limit(1)

  const tokens = (rows[0]?.googleTokens ?? null) as GoogleTokens | null

  // Prefer the fresh client token (known-good right after connecting). Fall back
  // to the stored token, refreshing it server-side when expired.
  let accessToken: string | null = clientToken
  if (!accessToken) {
    if (!tokens || (!tokens.access_token && !tokens.refresh_token)) {
      return NextResponse.json(
        { error: 'Google Calendar not connected', detail: 'Connect Google Calendar first.' },
        { status: 400 }
      )
    }
    try {
      const resolved = await ensureGoogleAccessToken(tokens)
      accessToken = resolved.accessToken
      if (resolved.refreshed) {
        await db
          .update(studySettings)
          .set({
            googleTokens: { ...tokens, access_token: accessToken, expires_at: resolved.expiresAt },
            updatedAt: new Date(),
          })
          .where(eq(studySettings.framEditUserId, userId))
      }
    } catch (err) {
      return NextResponse.json(
        {
          error: 'Google authorization expired',
          detail: err instanceof Error ? err.message : 'Reconnect Google Calendar.',
        },
        { status: 401 }
      )
    }
  }

  async function pushAll(activeToken: string) {
    const out: { summary: string; status: 'created' | 'error'; error?: string }[] = []
    for (const event of events) {
      try {
        await createCalendarEvent(activeToken, {
          summary: event.summary,
          description: event.description,
          startDateTime: event.startTime,
          endDateTime: event.endTime,
          colorId: event.colorId,
        })
        out.push({ summary: event.summary, status: 'created' })
      } catch (err) {
        out.push({ summary: event.summary, status: 'error', error: String(err) })
      }
    }
    return out
  }

  let results = await pushAll(accessToken!)

  // If everything failed with the client token (e.g. it expired or lacked
  // scope), retry once with the stored token refreshed server-side.
  const allFailed = results.length > 0 && results.every((r) => r.status === 'error')
  if (allFailed && clientToken && tokens && (tokens.access_token || tokens.refresh_token)) {
    try {
      const resolved = await ensureGoogleAccessToken(tokens)
      if (resolved.refreshed) {
        await db
          .update(studySettings)
          .set({
            googleTokens: { ...tokens, access_token: resolved.accessToken, expires_at: resolved.expiresAt },
            updatedAt: new Date(),
          })
          .where(eq(studySettings.framEditUserId, userId))
      }
      results = await pushAll(resolved.accessToken)
    } catch {
      /* keep the original (failed) results */
    }
  }

  const created = results.filter((r) => r.status === 'created').length
  const failed = results.filter((r) => r.status === 'error').length
  return NextResponse.json({ results, created, failed, total: events.length })
}
