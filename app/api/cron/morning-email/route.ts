import { db } from '@/lib/db'
import { studySettings, studentCache, automationLog } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import Groq from 'groq-sdk'
import nodemailer from 'nodemailer'
import type { StudentContext } from '@/lib/framedit-api'

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

/**
 * Morning Email Cron
 * Runs once per day (configured in vercel.json).
 * For each user who has morning email enabled:
 * 1. Loads their cached student context from Neon
 * 2. Generates a personalised study briefing via Groq
 * 3. Sends it via SMTP (configured via SMTP_* env vars)
 * 4. Logs the result to framer_automation_log
 */
export async function GET(request: Request) {
  const cronSecret = request.headers.get('x-cron-secret')
  if (cronSecret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Load all users with morning email enabled
  const users = await db
    .select()
    .from(studySettings)
    .where(eq(studySettings.morningEmailEnabled, true))

  if (users.length === 0) {
    return NextResponse.json({ message: 'No users with morning email enabled', sent: 0 })
  }

  // Set up SMTP transporter (uses environment variables set in Vercel Vars)
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT ?? '587'),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  })

  const results = await Promise.allSettled(
    users.map(async (user) => {
      // Load cached student context
      const cacheRows = await db
        .select()
        .from(studentCache)
        .where(eq(studentCache.framEditUserId, user.framEditUserId))
        .limit(1)

      if (cacheRows.length === 0) {
        throw new Error('No cached context for user')
      }

      const ctx = cacheRows[0].contextJson as unknown as StudentContext
      const firstName = (ctx.student?.fullName ?? ctx.student?.name ?? 'Student').split(' ')[0]
      const emailTo = user.morningEmailAddress ?? ctx.student?.email
      if (!emailTo) throw new Error('No email address')

      // Build context summary for the AI
      const incompleteCourses = (ctx.courses ?? [])
        .filter((c) => (c.progressPercent ?? 0) < 100)
        .map((c) => `${c.name} (${c.code}): ${c.progressPercent ?? 0}% done`)
        .join('\n')

      const upcomingEvents = (ctx.upcomingEvents ?? [])
        .filter((e) => e.daysUntil <= 7)
        .sort((a, b) => a.daysUntil - b.daysUntil)
        .map((e) => `- ${e.description} in ${e.daysUntil} days`)
        .join('\n')

      const studyHours = parseFloat(user.studyHoursPerDay as string) || 1.0
      const startTime = user.preferredStartTime ?? '09:00'

      // Generate briefing with Groq
      const completion = await groq.chat.completions.create({
        model: 'llama-3.3-70b-versatile',
        messages: [
          {
            role: 'system',
            content: `You are Framer, a study agent. Generate a concise morning study briefing email for ${firstName}.
Your briefing must include:
1. A warm 1-sentence greeting
2. Today's top 3 study priorities (specific course + topic names, starting at ${startTime}, ${studyHours}h available)
3. Any urgent deadlines in the next 7 days
4. One motivational sentence to close

Output as clean HTML body content (no <html>/<head>/<body> tags). Use <h2> for sections, <ul> for lists.
Be specific — use real course codes and topic names from the data provided.`
          },
          {
            role: 'user',
            content: `My courses:\n${incompleteCourses}\n\nUpcoming events:\n${upcomingEvents || 'None in next 7 days'}\n\nI have ${studyHours}h to study today, starting at ${startTime}.`
          }
        ],
        max_tokens: 600,
        temperature: 0.65,
      })

      const htmlContent = completion.choices[0].message.content ?? '<p>Your study briefing is ready.</p>'

      const todayStr = new Date().toLocaleDateString('en-GB', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
      })

      const emailHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #1a1a2e; max-width: 600px; margin: 0 auto; padding: 32px 24px; }
    h1 { font-size: 22px; color: #4F46E5; margin-bottom: 4px; }
    .date { font-size: 13px; color: #64748B; margin-bottom: 24px; }
    h2 { font-size: 14px; font-weight: 700; color: #1a1a2e; text-transform: uppercase; letter-spacing: 0.05em; margin-top: 24px; margin-bottom: 8px; }
    ul { margin: 0; padding-left: 18px; }
    li { margin-bottom: 6px; font-size: 14px; line-height: 1.5; }
    p { font-size: 14px; line-height: 1.6; }
    .footer { margin-top: 32px; padding-top: 16px; border-top: 1px solid #E2E8F0; font-size: 12px; color: #94A3B8; }
  </style>
</head>
<body>
  <h1>Good morning, ${firstName}</h1>
  <p class="date">${todayStr}</p>
  ${htmlContent}
  <div class="footer">
    Sent by Framer Agent &mdash; your personal academic study assistant.<br/>
    Manage your preferences at framer-agent/settings.
  </div>
</body>
</html>`

      await transporter.sendMail({
        from: `"Framer Agent" <${process.env.SMTP_USER}>`,
        to: emailTo,
        subject: `Your Study Plan for ${todayStr}`,
        html: emailHtml,
      })

      // Log success
      await db.insert(automationLog).values({
        framEditUserId: user.framEditUserId,
        actionType: 'morning_email',
        payload: { to: emailTo, subject: `Your Study Plan for ${todayStr}` },
        status: 'success',
      })
    })
  )

  const succeeded = results.filter((r) => r.status === 'fulfilled').length
  const failed = results.filter((r) => r.status === 'rejected').length

  // Log failures
  await Promise.allSettled(
    results
      .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      .map((r, i) =>
        db.insert(automationLog).values({
          framEditUserId: users[i]?.framEditUserId ?? 'unknown',
          actionType: 'morning_email',
          payload: null,
          status: 'error',
          errorMessage: r.reason instanceof Error ? r.reason.message : String(r.reason),
        })
      )
  )

  return NextResponse.json({ succeeded, failed, total: users.length })
}
