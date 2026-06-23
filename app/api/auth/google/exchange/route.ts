import { db } from '@/lib/db'
import { studySettings } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'crypto'
import { NextResponse } from 'next/server'

/**
 * POST /api/auth/google/exchange
 *
 * Completes the Google Identity Services **popup code flow**.
 * The browser obtains a one-time authorization `code` via a GIS popup and posts
 * it here together with the user's Supabase access token (Authorization header).
 *
 * We exchange the code for tokens server-side (so the client_secret never
 * touches the browser), persist the refresh token in framer_study_settings for
 * the nightly calendar-sync cron, and return the short-lived access_token to the
 * browser so it can immediately push events via /api/agent/calendar.
 */

/** Derive a stable user ID from the Supabase JWT sub claim. */
function getUserIdFromAuth(authHeader: string | null): string | null {
  if (!authHeader) return null
  try {
    const token = authHeader.replace('Bearer ', '')
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString())
    return payload.sub ?? null
  } catch {
    return null
  }
}

export async function POST(request: Request) {
  const userId = getUserIdFromAuth(request.headers.get('Authorization'))
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: 'Google OAuth env vars are not set' }, { status: 500 })
  }

  const { code } = await request.json().catch(() => ({ code: undefined }))
  if (!code) {
    return NextResponse.json({ error: 'Missing authorization code' }, { status: 400 })
  }

  // Exchange the code for tokens. For the GIS popup code flow the redirect_uri
  // must be the literal string "postmessage".
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: 'postmessage',
      grant_type: 'authorization_code',
    }),
  })

  if (!tokenRes.ok) {
    const detail = await tokenRes.text()
    console.error('[google-exchange] token exchange failed:', detail)
    return NextResponse.json({ error: 'Token exchange failed', detail }, { status: 502 })
  }

  const tokens = await tokenRes.json()
  if (!tokens.access_token) {
    return NextResponse.json({ error: 'No access_token in token response' }, { status: 502 })
  }

  // Persist tokens for the cron (merging so a re-connect without a fresh
  // refresh_token doesn't wipe a previously stored one).
  const existing = await db
    .select({ id: studySettings.id, googleTokens: studySettings.googleTokens })
    .from(studySettings)
    .where(eq(studySettings.framEditUserId, userId))
    .limit(1)

  const prior = (existing[0]?.googleTokens ?? null) as { refresh_token?: string } | null
  const tokensPayload = {
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token ?? prior?.refresh_token,
    expires_at: Date.now() + (tokens.expires_in ?? 3600) * 1000,
    scope: tokens.scope,
  }

  if (existing.length > 0) {
    await db
      .update(studySettings)
      .set({ googleTokens: tokensPayload, updatedAt: new Date() })
      .where(eq(studySettings.framEditUserId, userId))
  } else {
    await db.insert(studySettings).values({
      id: randomUUID(),
      framEditUserId: userId,
      studyHoursPerDay: '1.0',
      preferredStartTime: '08:00',
      morningBriefingTime: '08:00',
      morningEmailEnabled: false,
      morningEmailAddress: null,
      examDateOverrides: [],
      googleTokens: tokensPayload,
    })
  }

  // Hand the short-lived access token back to the browser for immediate use.
  return NextResponse.json({ access_token: tokens.access_token })
}
