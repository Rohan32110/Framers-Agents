import { db } from '@/lib/db'
import { studySettings } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'crypto'

/** Derive a stable user ID from the Supabase JWT sub claim */
function getUserIdFromAuth(authHeader: string): string | null {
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

export async function GET(request: Request) {
  const authHeader = request.headers.get('Authorization')
  if (!authHeader) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const userId = getUserIdFromAuth(authHeader)
  if (!userId) return Response.json({ error: 'Invalid token' }, { status: 401 })

  const rows = await db
    .select()
    .from(studySettings)
    .where(eq(studySettings.framEditUserId, userId))
    .limit(1)

  if (rows.length === 0) {
    // Return defaults
    return Response.json({
      studyHoursPerDay: 1.0,
      preferredStartTime: '08:00',
      morningBriefingTime: '09:00',
      morningEmailEnabled: false,
      morningEmailAddress: null,
      examDateOverrides: [],
      calendarAutoPushEnabled: false,
      googleConnected: false,
    })
  }

  const row = rows[0]
  return Response.json({
    studyHoursPerDay: parseFloat(row.studyHoursPerDay as string),
    preferredStartTime: row.preferredStartTime,
    morningBriefingTime: row.morningBriefingTime,
    morningEmailEnabled: row.morningEmailEnabled,
    morningEmailAddress: row.morningEmailAddress,
    examDateOverrides: row.examDateOverrides,
    calendarAutoPushEnabled: row.calendarAutoPushEnabled ?? false,
    // Boolean only — never leak the raw tokens to the browser.
    googleConnected: row.googleTokens != null,
  })
}

export async function POST(request: Request) {
  const authHeader = request.headers.get('Authorization')
  if (!authHeader) return Response.json({ error: 'Unauthorized' }, { status: 401 })

  const userId = getUserIdFromAuth(authHeader)
  if (!userId) return Response.json({ error: 'Invalid token' }, { status: 401 })

  const body = await request.json()
  const {
    studyHoursPerDay,
    preferredStartTime,
    morningBriefingTime,
    morningEmailEnabled,
    morningEmailAddress,
    examDateOverrides,
    googleTokens,
    calendarAutoPushEnabled,
  } = body

  const existing = await db
    .select({ id: studySettings.id })
    .from(studySettings)
    .where(eq(studySettings.framEditUserId, userId))
    .limit(1)

  const now = new Date()

  if (existing.length > 0) {
    await db
      .update(studySettings)
      .set({
        studyHoursPerDay: String(studyHoursPerDay ?? 1.0),
        preferredStartTime: preferredStartTime ?? '08:00',
        morningBriefingTime: morningBriefingTime ?? '08:00',
        morningEmailEnabled: morningEmailEnabled ?? false,
        morningEmailAddress: morningEmailAddress ?? null,
        examDateOverrides: examDateOverrides ?? [],
        googleTokens: googleTokens ?? undefined,
        calendarAutoPushEnabled: calendarAutoPushEnabled ?? false,
        updatedAt: now,
      })
      .where(eq(studySettings.framEditUserId, userId))
  } else {
    await db.insert(studySettings).values({
      id: randomUUID(),
      framEditUserId: userId,
      studyHoursPerDay: String(studyHoursPerDay ?? 1.0),
      preferredStartTime: preferredStartTime ?? '08:00',
      morningBriefingTime: morningBriefingTime ?? '08:00',
      morningEmailEnabled: morningEmailEnabled ?? false,
      morningEmailAddress: morningEmailAddress ?? null,
      examDateOverrides: examDateOverrides ?? [],
      googleTokens: googleTokens ?? null,
      calendarAutoPushEnabled: calendarAutoPushEnabled ?? false,
    })
  }

  return Response.json({ ok: true })
}
