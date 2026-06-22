import { db } from '@/lib/db'
import { studySettings, studentCache, automationLog } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import Groq from 'groq-sdk'
import nodemailer from 'nodemailer'
import type { StudentContext } from '@/lib/framedit-api'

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

  const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

  // Load all users with morning email enabled
  const users = await db
    .select()
    .from(studySettings)
    .where(eq(studySettings.morningEmailEnabled, true))

  if (users.length === 0) {
    return NextResponse.json({ message: 'No users with morning email enabled', sent: 0 })
  }

  // Set up SMTP transporter
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT ?? '587'),
    secure: process.env.SMTP_PORT === '465',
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

      if (cacheRows.length === 0) throw new Error('No cached context for user')

      const ctx = cacheRows[0].contextJson as unknown as StudentContext
      const firstName = (ctx.student?.fullName ?? ctx.student?.name ?? 'Student').split(' ')[0]
      const emailTo = user.morningEmailAddress ?? ctx.student?.email
      if (!emailTo) throw new Error('No email address for user')

      const incompleteCourses = (ctx.courses ?? [])
        .filter((c) => (c.progressPercent ?? 0) < 100)
        .map((c) => `${c.name} (${c.code}): ${c.progressPercent ?? 0}% done, ${c.completedTopics}/${c.totalTopics} subtopics completed`)
        .join('\n')

      const upcomingEvents = (ctx.upcomingEvents ?? [])
        .filter((e) => e.daysUntil <= 7)
        .sort((a, b) => a.daysUntil - b.daysUntil)
        .map((e) => `- ${e.description} in ${e.daysUntil} days (${e.eventType})`)
        .join('\n')

      const studyHours = parseFloat(user.studyHoursPerDay as string) || 1.0
      const startTime = user.preferredStartTime ?? '09:00'

      // Generate AI briefing
      const completion = await groq.chat.completions.create({
        model: 'llama-3.3-70b-versatile',
        messages: [
          {
            role: 'system',
            content: `You are Framer, a personal academic study agent. Generate a concise morning study briefing email for ${firstName}.
Include:
1. A warm 1-sentence greeting with the student's name
2. Today's top 3 study priorities — pick the most incomplete/urgent courses and suggest specific subtopics (be specific with names, not generic)
3. Any urgent events or exams in the next 7 days (if any)
4. A single motivational closing sentence

Format as clean HTML using: <h2> for section headings, <ul><li> for lists, <p> for paragraphs.
Do NOT include <html>, <head>, or <body> tags. Keep it concise — under 400 words.`
          },
          {
            role: 'user',
            content: `Student: ${firstName}\nStudy time available today: ${studyHours}h starting at ${startTime}\n\nMy courses:\n${incompleteCourses}\n\nUpcoming events:\n${upcomingEvents || 'No urgent events this week'}`
          }
        ],
        max_tokens: 700,
        temperature: 0.6,
      })

      const htmlContent = completion.choices[0].message.content ?? '<p>Your study briefing is ready.</p>'
      const todayStr = new Date().toLocaleDateString('en-GB', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      })

      const emailHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0F172A;max-width:600px;margin:0 auto;padding:32px 24px;background:#fff}
    .header{border-bottom:2px solid #EEF2FF;padding-bottom:16px;margin-bottom:24px}
    .brand{font-size:13px;font-weight:700;color:#4F46E5;letter-spacing:.05em;text-transform:uppercase}
    h1{font-size:24px;font-weight:700;margin:6px 0 4px;color:#0F172A}
    .date{font-size:13px;color:#64748B}
    h2{font-size:13px;font-weight:700;color:#4F46E5;text-transform:uppercase;letter-spacing:.08em;margin:20px 0 8px}
    ul{margin:0;padding-left:20px}
    li{margin-bottom:6px;font-size:14px;line-height:1.6;color:#1E293B}
    p{font-size:14px;line-height:1.6;color:#334155;margin:0 0 12px}
    .footer{margin-top:36px;padding-top:16px;border-top:1px solid #E2E8F0;font-size:11px;color:#94A3B8;text-align:center}
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">Framer Agent</div>
    <h1>Good morning, ${firstName}</h1>
    <div class="date">${todayStr}</div>
  </div>
  ${htmlContent}
  <div class="footer">
    Sent automatically by Framer &mdash; your personal academic study agent.<br/>
    Manage your email preferences at framer-agent/settings.
  </div>
</body>
</html>`

      await transporter.sendMail({
        from: `"Framer Agent" <${process.env.SMTP_USER}>`,
        to: emailTo,
        subject: `Your Study Plan — ${todayStr}`,
        html: emailHtml,
      })

      await db.insert(automationLog).values({
        framEditUserId: user.framEditUserId,
        actionType: 'morning_email',
        payload: { to: emailTo },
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
