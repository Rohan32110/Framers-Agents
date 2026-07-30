import nodemailer from 'nodemailer'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { studySettings, studentCache, automationLog } from '@/lib/db/schema'
import { groqWithFallback } from '@/lib/groq'
import { asStudentContext, firstNameOf } from '@/lib/utils'
import { buildTodayPlan, buildSevenDayPlan } from '@/lib/agent/scheduler'
import type { ExamOverride } from '@/lib/agent/merge-context'
import { resolveFrom } from '@/lib/email'
import { greetingForHour } from '@/lib/utils'

export interface SendBriefingInput {
  /** Framedit user id — the key for settings and cached context. */
  userId: string
  /** Explicit recipient. Falls back to the configured address, then the account email. */
  to?: string
  /** 0 = today (default), 1 = tomorrow. Anything else is clamped to this range. */
  dayOffset?: number
  /** Recorded on the automation log so manual and agent sends are distinguishable. */
  actionType?: string
}

export type SendBriefingResult =
  | { ok: true; to: string; blockCount: number; subject: string }
  | { ok: false; error: string }

/**
 * Build and send a study-briefing email for one user.
 *
 * Never throws — every failure path returns `{ ok: false, error }` so callers
 * (an HTTP route or an LLM tool) can report the real outcome. This matters most
 * for the agent: it must be able to say "email isn't configured" rather than
 * claiming a send that never happened.
 */
export async function sendBriefingEmail(
  input: SendBriefingInput
): Promise<SendBriefingResult> {
  const { userId, actionType = 'morning_email_manual' } = input
  const dayOffset = input.dayOffset === 1 ? 1 : 0

  const rows = await db
    .select()
    .from(studySettings)
    .where(eq(studySettings.framEditUserId, userId))
    .limit(1)

  if (rows.length === 0) {
    return { ok: false, error: 'No settings found. Save your settings first.' }
  }
  const user = rows[0]

  const cacheRows = await db
    .select()
    .from(studentCache)
    .where(eq(studentCache.framEditUserId, userId))
    .limit(1)

  const ctx = cacheRows.length > 0 ? asStudentContext(cacheRows[0].contextJson) : null
  const firstName = ctx ? firstNameOf(ctx.student) : 'Student'

  // Explicit target → configured morning address → the student's account email.
  const emailTo = input.to || user.morningEmailAddress || ctx?.student?.email
  if (!emailTo) {
    return {
      ok: false,
      error:
        'No email address available. Add one in Settings, or make sure your account has an email.',
    }
  }

  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return {
      ok: false,
      error: 'Email is not configured on the server (SMTP_USER / SMTP_PASS missing).',
    }
  }

  const studyHours = parseFloat(user.studyHoursPerDay as string) || 1.0
  const startTime = user.preferredStartTime ?? '09:00'
  const overrides = (user.examDateOverrides ?? []) as ExamOverride[]

  const incompleteCourses = (ctx?.courses ?? [])
    .filter((c) => (c.progressPercent ?? 0) < 100)
    .map(
      (c) =>
        `${c.name} (${c.code}): ${c.progressPercent ?? 0}% done, ${c.completedTopics}/${c.totalTopics} subtopics`
    )
    .join('\n')

  const upcomingEvents = (ctx?.upcomingEvents ?? [])
    .filter((e) => e.daysUntil <= 7)
    .sort((a, b) => a.daysUntil - b.daysUntil)
    .map((e) => `- ${e.description} in ${e.daysUntil} days (${e.eventType})`)
    .join('\n')

  // Same deterministic scheduler the dashboard and chat use, so the emailed
  // blocks are exactly the blocks the student sees in the app.
  const scheduleInput = {
    courses: ctx?.courses ?? [],
    events: ctx?.upcomingEvents ?? [],
    overrides,
    studyHoursPerDay: studyHours,
    preferredStartTime: startTime,
  }
  const plan = !ctx
    ? { blocks: [] }
    : dayOffset === 1
      ? (buildSevenDayPlan({ ...scheduleInput, days: 2 })[1] ?? { blocks: [] })
      : buildTodayPlan(scheduleInput)

  const blocks = plan.blocks ?? []
  const blockList = blocks
    .map((b) => `- ${b.startLabel}–${b.endLabel}: ${b.courseName} (${b.subtopics[0] ?? 'continue'})`)
    .join('\n')

  const dayWord = dayOffset === 1 ? "tomorrow's" : "today's"

  const dhakaHour = parseInt(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      hour12: false,
    }).format(new Date()),
    10,
  )
  const greeting = greetingForHour(dhakaHour)

  let htmlContent = '<p>Study hard and make progress on your courses!</p>'
  try {
    const completion = await groqWithFallback({
      messages: [
        {
          role: 'system',
          content: `You are Framer, a personal academic study agent. Generate a concise study briefing email for ${firstName}.
It is ${greeting.toLowerCase().replace('good ', '')} in Dhaka right now — if you greet the student, say "${greeting}", never a different time of day.
Include: a warm greeting, ${dayWord} top 3 study priorities with specific topic names, urgent events (if any), and a motivational closing.
Format as clean HTML using <h2>, <ul><li>, <p>. Do NOT include <html>, <head>, or <body> tags. Under 350 words.`,
        },
        {
          role: 'user',
          content: `Student: ${firstName}\nStudy time: ${studyHours}h starting at ${startTime}\n\n${dayWord} blocks:\n${blockList || 'No blocks scheduled'}\n\nCourses:\n${incompleteCourses || 'No course data'}\n\nUpcoming events:\n${upcomingEvents || 'None this week'}`,
        },
      ],
      max_tokens: 600,
      temperature: 0.6,
    })
    htmlContent = completion.choices[0].message.content ?? htmlContent
  } catch {
    // Keep the fallback copy — a briefing without AI prose still beats no email.
  }

  const target = new Date()
  if (dayOffset === 1) target.setDate(target.getDate() + 1)
  const dateStr = target.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const subject = `Your Study Briefing — ${dateStr}`
  const emailHtml = renderBriefingHtml({ firstName, dateStr, htmlContent })

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST ?? 'smtp.gmail.com',
      port: parseInt(process.env.SMTP_PORT ?? '587'),
      secure: process.env.SMTP_PORT === '465',
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })

    await transporter.sendMail({
      from: resolveFrom(),
      to: emailTo,
      subject,
      html: emailHtml,
    })

    await db
      .insert(automationLog)
      .values({
        framEditUserId: userId,
        actionType,
        payload: { to: emailTo, dayOffset, blockCount: blocks.length },
        status: 'success',
      })
      .catch(() => {
        /* logging must never fail the send */
      })

    return { ok: true, to: emailTo, blockCount: blocks.length, subject }
  } catch (err) {
    let msg = err instanceof Error ? err.message : String(err)
    // Resend (and most providers) reject sends to anyone but the account owner
    // until a domain is verified. Surface that as advice, not a raw SMTP dump.
    if (/only send testing emails to your own email address/i.test(msg)) {
      const owner = msg.match(/\(([^)]+@[^)]+)\)/)?.[1]
      msg =
        `Your email provider is still in test mode: it only accepts ${owner ?? 'the account owner address'}. ` +
        `Either set that as your briefing address in Settings, or verify a domain with your provider and update SMTP_FROM.`
    }
    await db
      .insert(automationLog)
      .values({
        framEditUserId: userId,
        actionType,
        payload: { to: emailTo, dayOffset },
        status: 'error',
        errorMessage: msg,
      })
      .catch(() => {
        /* non-fatal */
      })
    return { ok: false, error: `Failed to send email: ${msg}` }
  }
}

function renderBriefingHtml({
  firstName,
  dateStr,
  htmlContent,
}: {
  firstName: string
  dateStr: string
  htmlContent: string
}) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#0F172A;max-width:600px;margin:0 auto;padding:32px 24px;background:#fff}
    .header{background:linear-gradient(135deg,#0EA5E9,#2563EB);border-radius:16px;padding:24px;margin-bottom:24px}
    .brand{font-size:12px;font-weight:700;color:rgba(255,255,255,0.7);letter-spacing:.1em;text-transform:uppercase;margin-bottom:6px}
    h1{font-size:22px;font-weight:700;margin:0 0 4px;color:#fff}
    .date{font-size:13px;color:rgba(255,255,255,0.75)}
    h2{font-size:12px;font-weight:700;color:#0EA5E9;text-transform:uppercase;letter-spacing:.08em;margin:20px 0 8px}
    ul{margin:0;padding-left:20px}
    li{margin-bottom:6px;font-size:14px;line-height:1.6;color:#1E293B}
    p{font-size:14px;line-height:1.6;color:#334155;margin:0 0 12px}
    .footer{margin-top:36px;padding-top:16px;border-top:1px solid #E2E8F0;font-size:11px;color:#94A3B8;text-align:center}
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">Framer Agent</div>
    <h1>Hi ${firstName} 👋</h1>
    <div class="date">${dateStr}</div>
  </div>
  ${htmlContent}
  <div class="footer">
    Sent by Framer — your personal academic study agent.<br/>
    Manage preferences at framer-agent/settings.
  </div>
</body>
</html>`
}
