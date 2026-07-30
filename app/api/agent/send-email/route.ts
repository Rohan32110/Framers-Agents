import { NextResponse } from 'next/server'
import { sendBriefingEmail } from '@/lib/agent/email-briefing'
import { userIdFromBearer } from '@/lib/cron-auth'

export const runtime = 'nodejs'
export const maxDuration = 60

/** Status code for a failure message, so the UI keeps its existing behaviour. */
function statusFor(error: string): number {
  if (error.includes('not configured on the server')) return 503
  // A provider still in test mode is a configuration problem the user can fix,
  // not a server fault — 400 so the UI shows the message instead of a generic
  // "Internal Server Error".
  if (error.includes('still in test mode')) return 400
  if (error.startsWith('Failed to send email')) return 500
  return 400
}

/** POST /api/agent/send-email — Manually send today's study briefing to the user. */
export async function POST(req: Request) {
  const userId = await userIdFromBearer(req.headers.get('Authorization'))
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => ({}))

  const result = await sendBriefingEmail({
    userId,
    to: body.to,
    dayOffset: body.dayOffset,
  })

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: statusFor(result.error) })
  }

  return NextResponse.json({ ok: true, to: result.to })
}
