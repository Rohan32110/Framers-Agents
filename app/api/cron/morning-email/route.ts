import { db } from '@/lib/db'
import { studySettings, studentCache, automationLog } from '@/lib/db/schema'
import { eq, and, gte } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import nodemailer from 'nodemailer'
import { groqWithFallback } from '@/lib/groq'
import { asStudentContext, firstNameOf } from '@/lib/utils'
import { isAuthorizedCron } from '@/lib/cron-auth'
import { resolveFrom } from '@/lib/email'
import { buildTodayPlan } from '@/lib/agent/scheduler'
import { mergeExamOverrides, type ExamOverride } from '@/lib/agent/merge-context'
import { greetingForHour } from '@/lib/utils'
import { getCarryForward, dhakaDateStr } from '@/lib/agent/block-status'
import { daysUntilDate } from '@/lib/utils'

export const maxDuration = 60

/** Current Asia/Dhaka time as { hhmm: "HH:MM", dateStr: "YYYY-MM-DD" }. */
function dhakaNow(): { hour: number; minute: number; dateStr: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date())
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  const hour = parseInt(get('hour'), 10) % 24
  const minute = parseInt(get('minute'), 10)
  const dateStr = `${get('year')}-${get('month')}-${get('day')}`
  return { hour, minute, dateStr }
}

/**
 * Send morning briefing emails to all enabled users (once per day).
 *
 * Runs once daily on Vercel Hobby (the plan can't fire per-user times), so it
 * sends to every user with morningEmailEnabled who hasn't already received a
 * successful email today (idempotency guard prevents duplicates).
 *
 * Exported so the merged /api/cron/daily-tasks cron can call it directly
 * without an HTTP self-request.
 */
export async function runMorningEmails(): Promise<{ sent: number; skipped: number; failed: number; total: number }> {
  const { hour, minute, dateStr } = dhakaNow()
  // Briefing time is user-configurable, so an "evening briefing" must not open
  // with "Good morning". Derived from the actual Dhaka send hour.
  const greeting = greetingForHour(hour)

  const enabled = await db
    .select()
    .from(studySettings)
    .where(eq(studySettings.morningEmailEnabled, true))

  // Only email users whose chosen send time falls in the CURRENT 15-min Dhaka
  // window. This honors the per-user "Send at" setting — an external scheduler
  // (GitHub Actions) pings this endpoint every 15 min so each window is covered.
  const nowWindow = Math.floor(minute / 15) * 15
  const users = enabled.filter((u) => {
    const chosen = (u.morningBriefingTime ?? '09:00').slice(0, 5)
    const [ch, cm] = chosen.split(':').map(Number)
    if (!Number.isFinite(ch)) return false
    return ch === hour && Math.floor((cm || 0) / 15) * 15 === nowWindow
  })

  if (users.length === 0) {
    return { sent: 0, skipped: 0, failed: 0, total: 0 }
  }

  // Idempotency: skip users who already got a successful email today.
  const startOfDhakaDay = new Date(`${dateStr}T00:00:00+06:00`)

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
      // Idempotency — skip if a successful morning email was already logged today.
      const sentToday = await db
        .select({ id: automationLog.id })
        .from(automationLog)
        .where(
          and(
            eq(automationLog.framEditUserId, user.framEditUserId),
            eq(automationLog.actionType, 'morning_email'),
            eq(automationLog.status, 'success'),
            gte(automationLog.executedAt, startOfDhakaDay)
          )
        )
        .limit(1)
      if (sentToday.length > 0) return 'skipped'

      // Load cached student context
      const cacheRows = await db
        .select()
        .from(studentCache)
        .where(eq(studentCache.framEditUserId, user.framEditUserId))
        .limit(1)

      if (cacheRows.length === 0) throw new Error('No cached context for user')

      const ctx = asStudentContext(cacheRows[0].contextJson)
      const firstName = firstNameOf(ctx.student)
      const emailTo = user.morningEmailAddress ?? ctx.student?.email
      if (!emailTo) throw new Error('No email address for user')

      const studyHours = parseFloat(user.studyHoursPerDay as string) || 1.0
      const startTime = user.preferredStartTime ?? '09:00'
      const overrides = (user.examDateOverrides ?? []) as ExamOverride[]

      const incompleteCourses = (ctx.courses ?? [])
        .filter((c) => (c.progressPercent ?? 0) < 100)
        .map((c) => `${c.name} (${c.code}): ${c.progressPercent ?? 0}% done, ${c.completedTopics}/${c.totalTopics} subtopics completed`)
        .join('\n')

      // Merge manual exam-date overrides so the AI sees the SAME authoritative
      // dates the study plan uses (previously overrides were ignored here, so an
      // exam set 2 days out wrongly read as "nothing this week").
      const mergedEvents = mergeExamOverrides(ctx.upcomingEvents ?? [], overrides, ctx.courses ?? [])
      const withDays = mergedEvents
        .map((e) => ({ ...e, daysUntil: daysUntilDate(e.date) }))
        // Future events within a week only — past events were wrongly included
        // (daysUntil <= 7 also matched negatives), making the AI say "nothing".
        .filter((e) => e.daysUntil >= 0 && e.daysUntil <= 7)
        .sort((a, b) => a.daysUntil - b.daysUntil)
      const upcomingEvents = withDays
        .map((e) => `- ${e.description} in ${e.daysUntil} days (${e.eventType})`)
        .join('\n')
      // Explicit urgent flag so the model can't gloss over an exam this week.
      const urgentExams = withDays.filter((e) => e.eventType === 'exam' || e.eventType === 'ct')
      const urgentLine = urgentExams.length > 0
        ? `URGENT THIS WEEK: ${urgentExams.map((e) => `${e.description} in ${e.daysUntil} day${e.daysUntil === 1 ? '' : 's'}`).join('; ')}`
        : ''

      // Concrete time-blocked plan for today (deterministic scheduler), with
      // yesterday's skipped / too-hard blocks carried forward first.
      const carryForward = await getCarryForward(user.framEditUserId, dhakaDateStr())
      const todayPlan = buildTodayPlan({
        courses: ctx.courses ?? [],
        events: ctx.upcomingEvents ?? [],
        overrides,
        studyHoursPerDay: studyHours,
        preferredStartTime: startTime,
        carryForward,
      })
      const todayBlocks = todayPlan.blocks
        .map((b) => `- ${b.startLabel}–${b.endLabel}: ${b.courseName} (${b.subtopics[0] ?? 'continue'})`)
        .join('\n')

      // Generate AI briefing
      const completion = await groqWithFallback({
        messages: [
          {
            role: 'system',
            content: `You are Framer, a personal academic study agent. Generate a concise study briefing email for ${firstName}.
It is currently ${greeting.toLowerCase().replace('good ', '')} in Dhaka (${hour}:00, 24h). Your greeting MUST match that time of day — say "${greeting}", never a different one.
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
            content: `Student: ${firstName}\nStudy time available today: ${studyHours}h starting at ${startTime}\n${urgentLine ? `\n${urgentLine}\n` : ''}\nToday's scheduled study blocks:\n${todayBlocks || 'No blocks scheduled — suggest priorities'}\n\nMy courses:\n${incompleteCourses}\n\nUpcoming events:\n${upcomingEvents || 'No urgent events this week'}`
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
    <h1>${greeting}, ${firstName}</h1>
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
        from: resolveFrom(),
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
      return 'sent'
    })
  )

  const sent = results.filter((r) => r.status === 'fulfilled' && r.value === 'sent').length
  const skipped = results.filter((r) => r.status === 'fulfilled' && r.value === 'skipped').length
  const failed = results.filter((r) => r.status === 'rejected').length

  // Log failures — index against the original `users` array, not the filtered list.
  await Promise.allSettled(
    results.flatMap((r, i) =>
      r.status === 'rejected'
        ? [
            db.insert(automationLog).values({
              framEditUserId: users[i]?.framEditUserId ?? 'unknown',
              actionType: 'morning_email',
              payload: null,
              status: 'error',
              errorMessage: r.reason instanceof Error ? r.reason.message : String(r.reason),
            }),
          ]
        : []
    )
  )

  return { sent, skipped, failed, total: users.length }
}

/** Standalone cron entrypoint (kept for manual triggering / Pro plans). */
export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const summary = await runMorningEmails()
  return NextResponse.json(summary)
}
