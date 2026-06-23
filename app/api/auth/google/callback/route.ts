import { db } from '@/lib/db'
import { studySettings } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'crypto'
import { NextResponse } from 'next/server'

/**
 * Google OAuth 2.0 callback.
 * Exchanges the code for tokens and stores them in framer_study_settings.
 * Uses the Supabase session cookie (forwarded automatically) to identify the user.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const error = searchParams.get('error')

  if (error || !code) {
    return NextResponse.redirect(`${origin}/framer-agent/settings?google=error`)
  }

  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(`${origin}/framer-agent/settings?google=missing_env`)
  }

  try {
    // Exchange code for tokens
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: 'authorization_code',
      }),
    })

    if (!tokenRes.ok) {
      console.error('[google-callback] token exchange failed:', await tokenRes.text())
      return NextResponse.redirect(`${origin}/framer-agent/settings?google=token_error`)
    }

    const tokens = await tokenRes.json()

    // Get user info to identify which Framedit user this is
    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    })
    if (!userInfoRes.ok) {
      console.error('[google-callback] userinfo failed:', await userInfoRes.text())
      return NextResponse.redirect(`${origin}/framer-agent/settings?google=no_email`)
    }
    const userInfo = await userInfoRes.json()
    const googleEmail = userInfo.email as string

    if (!googleEmail) {
      return NextResponse.redirect(`${origin}/framer-agent/settings?google=no_email`)
    }

    // We store tokens keyed by google email (matched against student email at runtime)
    // First try to find a settings row with a matching email field
    const allRows = await db.select().from(studySettings)
    const matchedRow = allRows.find(
      (r) => (r.morningEmailAddress ?? '').toLowerCase() === googleEmail.toLowerCase()
    )

    const tokensPayload = {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_at: Date.now() + (tokens.expires_in ?? 3600) * 1000,
      scope: tokens.scope,
      google_email: googleEmail,
    }

    if (matchedRow) {
      await db
        .update(studySettings)
        .set({ googleTokens: tokensPayload, updatedAt: new Date() })
        .where(eq(studySettings.framEditUserId, matchedRow.framEditUserId))
    } else {
      // Store a temporary row keyed by google email — will be associated on next settings save
      await db.insert(studySettings).values({
        id: randomUUID(),
        framEditUserId: `google_pending_${googleEmail}`,
        studyHoursPerDay: '1.0',
        preferredStartTime: '08:00',
        morningBriefingTime: '08:00',
        morningEmailEnabled: false,
        morningEmailAddress: googleEmail,
        examDateOverrides: [],
        googleTokens: tokensPayload,
      })
    }

    return NextResponse.redirect(`${origin}/framer-agent/settings?google=connected`)
  } catch (err) {
    console.error('[google-callback] error:', err)
    return NextResponse.redirect(`${origin}/framer-agent/settings?google=error`)
  }
}
