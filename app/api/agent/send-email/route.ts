import { db } from '@/lib/db'
import { studySettings, studentCache, automationLog } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import nodemailer from 'nodemailer'
import { groqWithFallback } from '@/lib/groq'
import { asStudentContext, firstNameOf } from '@/lib/utils'
import { buildTodayPlan } from '@/lib/agent/scheduler'
import type { ExamOverride } from '@/lib/agent/merge-context'
import { resolveFrom } from '@/lib/email'

export const runtime = 'nodejs'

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

/** POST /api/agent/send-email — Manually send today's study briefing to the user. */
export async function POST(req: Request) {
  const userId = getUserIdFromAuth(req.headers.get('Authorization'))
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const rows = await db
    .select()
    .from(studySettings)
    .where(eq(studySettings.framEditUserId, userId))
    .limit(1)

  if (rows.length === 0) {
    return NextResponse.json({ error: 'No settings found. Save your settings first.' }, { status: 400 })
  }

  const user = rows[0]
  const body = await req.json().catch(() => ({}))

  // Load student context from cache (also used to fall back to the student's
  // own email when no dedicated morning-email address is configured).
  const cacheRows = await db
    .select()
    .from(studentCache)
    .where(eq(studentCache.framEditUserId, userId))
    .limit(1)

  const ctx = cacheRows.length > 0 ? asStudentContext(cacheRows[0].contextJson) : null
  const firstName = ctx ? firstNameOf(ctx.student) : 'Student'

  // Prefer an explicit target, then the configured morning address, then the
  // student's account email. Only fail if none of those exist.
  const emailTo = body.to || user.morningEmailAddress || ctx?.student?.email
  if (!emailTo) {
    return NextResponse.json(
      { error: 'No email address available. Add one in Settings, or make sure your account has an email.' },
      { status: 400 }
    )
  }

  // SMTP must be configured for any email to send. Surface this clearly rather
  // than failing deep inside nodemailer with a cryptic transport error.
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return NextResponse.json(
      { error: 'Email is not configured on the server (SMTP_USER / SMTP_PASS missing).' },
      { status: 503 }
    )
  }

  const studyHours = parseFloat(user.studyHoursPerDay as string) || 1.0
  const startTime = user.preferredStartTime ?? '09:00'
  const overrides = (user.examDateOverrides ?? []) as ExamOverride[]

  const incompleteCourses = (ctx?.courses ?? [])
    .filter((c) => (c.progressPercent ?? 0) < 100)
    .map((c) => `${c.name} (${c.code}): ${c.progressPercent ?? 0}% done, ${c.completedTopics}/${c.totalTopics} subtopics`)
    .join('\n')

  const upcomingEvents = (ctx?.upcomingEvents ?? [])
    .filter((e) => e.daysUntil <= 7)
    .sort((a, b) => a.daysUntil - b.daysUntil)
    .map((e) => `- ${e.description} in ${e.daysUntil} days (${e.eventType})`)
    .join('\n')

  const todayPlan = ctx ? buildTodayPlan({
    courses: ctx.courses ?? [],
    events: ctx.upcomingEvents ?? [],
    overrides,
    studyHoursPerDay: studyHours,
    preferredStartTime: startTime,
  }) : { blocks: [] }

  const todayBlocks = todayPlan.blocks
    .map((b) => `- ${b.startLabel}–${b.endLabel}: ${b.courseName} (${b.subtopics[0] ?? 'continue'})`)
    .join('\n')

  let htmlContent = '<p>Study hard today and make progress on your courses!</p>'
  try {
    const completion = await groqWithFallback({
      messages: [
        {
          role: 'system',
          content: `You are Framer, a personal academic study agent. Generate a concise study briefing email for ${firstName}.
Include: a warm greeting, today's top 3 study priorities with specific topic names, urgent events (if any), and a motivational closing.
Format as clean HTML using <h2>, <ul><li>, <p>. Do NOT include <html>, <head>, or <body> tags. Under 350 words.`,
        },
        {
          role: 'user',
          content: `Student: ${firstName}\nStudy time: ${studyHours}h starting at ${startTime}\n\nToday's blocks:\n${todayBlocks || 'No blocks scheduled'}\n\nCourses:\n${incompleteCourses || 'No course data'}\n\nUpcoming events:\n${upcomingEvents || 'None this week'}`,
        },
      ],
      max_tokens: 600,
      temperature: 0.6,
    })
    htmlContent = completion.choices[0].message.content ?? htmlContent
  } catch {
    // Use fallback content
  }

  const todayStr = new Date().toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })

  const emailHtml = `<!DOCTYPE html>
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
    <h1>Good morning, ${firstName} 👋</h1>
    <div class="date">${todayStr}</div>
  </div>
  ${htmlContent}
  <div class="footer">
    Sent by Framer — your personal academic study agent.<br/>
    Manage preferences at framer-agent/settings.
  </div>
</body>
</html>`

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
      subject: `Your Study Briefing — ${todayStr}`,
      html: emailHtml,
    })

    await db.insert(automationLog).values({
      framEditUserId: userId,
      actionType: 'morning_email_manual',
      payload: { to: emailTo },
      status: 'success',
    })

    return NextResponse.json({ ok: true, to: emailTo })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    await db.insert(automationLog).values({
      framEditUserId: userId,
      actionType: 'morning_email_manual',
      payload: { to: emailTo },
      status: 'error',
      errorMessage: msg,
    }).catch(() => {/* non-fatal */})
    return NextResponse.json({ error: 'Failed to send email', detail: msg }, { status: 500 })
  }
}
