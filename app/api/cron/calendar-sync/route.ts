import { db } from '@/lib/db'
import { studySettings, studentCache, automationLog } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { asStudentContext, daysUntilDate, firstNameOf } from '@/lib/utils'
import { isAuthorizedCron } from '@/lib/cron-auth'

/**
 * Google Calendar Auto-Sync Cron
 * Runs every day at midnight + 5 min, after the Framedit sync has run.
 * For each user who has Google connected:
 * 1. Reads their cached student context (post-midnight refresh)
 * 2. Computes "what is still incomplete today" → tomorrow's study blocks
 * 3. Creates/updates Google Calendar events for the next 7 days
 * 4. Logs the operation
 */

interface GoogleTokens {
  access_token: string
  refresh_token?: string
  expires_at?: number
  google_email?: string
}

async function refreshGoogleToken(tokens: GoogleTokens): Promise<string> {
  // If token is still valid, return as-is
  if (tokens.expires_at && tokens.expires_at > Date.now() + 60000) {
    return tokens.access_token
  }
  // Refresh
  if (!tokens.refresh_token) throw new Error('No refresh token available')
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
  if (!res.ok) throw new Error('Token refresh failed')
  const data = await res.json()
  if (!data.access_token) throw new Error('No access_token in refresh response')
  return data.access_token as string
}

async function createCalendarEvent(accessToken: string, event: {
  summary: string
  description: string
  startDateTime: string
  endDateTime: string
  colorId?: string
}) {
  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      summary: event.summary,
      description: event.description,
      start: { dateTime: event.startDateTime, timeZone: 'Asia/Dhaka' },
      end: { dateTime: event.endDateTime, timeZone: 'Asia/Dhaka' },
      colorId: event.colorId ?? '7', // 7 = teal/cyan
      source: { title: 'Framer Agent', url: 'https://framer-agent.vercel.app' },
    }),
  })
  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Calendar API error: ${err}`)
  }
  return res.json()
}

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Get all users with Google tokens
  const users = await db
    .select()
    .from(studySettings)

  const connectedUsers = users.filter((u) => u.googleTokens != null)

  if (connectedUsers.length === 0) {
    return NextResponse.json({ message: 'No users with Google connected', synced: 0 })
  }

  const results = await Promise.allSettled(
    connectedUsers.map(async (user) => {
      const tokens = user.googleTokens as GoogleTokens
      if (!tokens?.access_token) throw new Error('No access token')

      // Load student context
      const cacheRows = await db
        .select()
        .from(studentCache)
        .where(eq(studentCache.framEditUserId, user.framEditUserId))
        .limit(1)

      if (cacheRows.length === 0) throw new Error('No cached context')

      const ctx = asStudentContext(cacheRows[0].contextJson)
      const firstName = firstNameOf(ctx.student)

      // Refresh access token if needed
      const accessToken = await refreshGoogleToken(tokens)

      const studyHours = parseFloat(user.studyHoursPerDay as string) || 1.0
      const startTime = user.preferredStartTime ?? '09:00'
      const [parsedHour, parsedMin] = startTime.split(':').map(Number)
      // Fall back to 9:00 if preferredStartTime is malformed (would otherwise be NaN).
      const startHour = Number.isFinite(parsedHour) ? parsedHour : 9
      const startMin = Number.isFinite(parsedMin) ? parsedMin : 0

      // Build study events for the next 7 days
      const eventsCreated: string[] = []
      const examOverrides = (user.examDateOverrides ?? []) as Array<{ courseCode: string; date: string }>

      // Pick top incomplete courses sorted by urgency (fewest days to exam first)
      const incompleteCourses = (ctx.courses ?? [])
        .filter((c) => (c.progressPercent ?? 0) < 100)
        .map((c) => {
          const override = examOverrides.find((o) => o.courseCode === c.code)
          let daysUntilExam = 999
          if (override?.date) {
            daysUntilExam = daysUntilDate(override.date)
          } else {
            const event = ctx.upcomingEvents?.find(
              (e) => (e.eventType === 'exam' || e.eventType === 'ct') &&
                e.description.toLowerCase().includes(c.code.toLowerCase())
            )
            if (event) daysUntilExam = event.daysUntil
          }
          return { ...c, daysUntilExam }
        })
        .sort((a, b) => a.daysUntilExam - b.daysUntilExam)

      // Create one event per day for the next 7 days
      for (let dayOffset = 1; dayOffset <= 7; dayOffset++) {
        const date = new Date()
        date.setDate(date.getDate() + dayOffset)
        const dateStr = date.toISOString().split('T')[0]

        // Distribute study hours across top 3 courses
        const topCourses = incompleteCourses.slice(0, 3)
        const hoursPerCourse = studyHours / Math.max(topCourses.length, 1)

        let currentHour = startHour
        let currentMin = startMin

        for (const course of topCourses) {
          // Find next incomplete subtopics
          const nextSubtopics = (course.topics ?? [])
            .filter((t) => !t.completed)
            .slice(0, 3)
            .map((t) => `• ${t.title}`)
            .join('\n')

          const startISO = `${dateStr}T${String(currentHour).padStart(2, '0')}:${String(currentMin).padStart(2, '0')}:00`
          const endTotalMins = currentHour * 60 + currentMin + Math.round(hoursPerCourse * 60)
          const endHour = Math.floor(endTotalMins / 60)
          const endMin = endTotalMins % 60
          const endISO = `${dateStr}T${String(endHour).padStart(2, '0')}:${String(endMin).padStart(2, '0')}:00`

          await createCalendarEvent(accessToken, {
            summary: `[Framer] Study: ${course.code}`,
            description: `Framer Agent scheduled study session for ${firstName}.\n\nCourse: ${course.name}\nProgress: ${course.progressPercent}%\n\nSubtopics to cover:\n${nextSubtopics || 'Continue from where you left off'}\n\n⚡ Auto-generated by Framer Agent`,
            startDateTime: startISO,
            endDateTime: endISO,
          })

          eventsCreated.push(`${dateStr} ${course.code}`)
          currentHour = endHour
          currentMin = endMin + 15 // 15 min break between sessions
        }
      }

      await db.insert(automationLog).values({
        framEditUserId: user.framEditUserId,
        actionType: 'calendar_sync',
        payload: { eventsCreated: eventsCreated.length, courses: eventsCreated },
        status: 'success',
      })

      return eventsCreated.length
    })
  )

  const succeeded = results.filter((r) => r.status === 'fulfilled').length
  const failed = results.filter((r) => r.status === 'rejected').length

  return NextResponse.json({ succeeded, failed, total: connectedUsers.length })
}
