import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { getStudentContext } from '@/lib/agent/context'
import { webpush } from '@/lib/web-push'
import { groqWithFallback } from '@/lib/groq'
import { firstNameOf } from '@/lib/utils'
import { isAuthorizedCron } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import { studySettings } from '@/lib/db/schema'

export const maxDuration = 60

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // Use service role client to query all users (bypasses RLS)
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { data: subscriptions, error } = await supabase
    .from('push_subscriptions')
    .select('user_id, subscription')

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Current Dhaka time, used to fire each user's briefing at THEIR chosen
  // morningBriefingTime — not at whatever tick happens to run first. Mirrors the
  // window logic in cron/morning-email so the push and the email agree on "when".
  const dhakaParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(new Date())
  const dhakaHour = Number(dhakaParts.find((p) => p.type === 'hour')?.value ?? '0')
  const dhakaMinute = Number(dhakaParts.find((p) => p.type === 'minute')?.value ?? '0')
  const nowWindow = Math.floor(dhakaMinute / 15) * 15

  // Per-user chosen briefing time (HH:MM). Absent row → default 08:00.
  const settingsRows = await db
    .select({ userId: studySettings.framEditUserId, time: studySettings.morningBriefingTime })
    .from(studySettings)
  const timeByUser = new Map(settingsRows.map((r) => [r.userId, (r.time ?? '08:00').slice(0, 5)]))

  // Once-per-user-per-day guard. The GitHub Actions scheduler pings this every
  // 15 minutes, so without this every user would get ~96 morning pushes a day.
  const dhakaToday = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
  const startOfDhakaDay = new Date(`${dhakaToday}T00:00:00+06:00`).toISOString()

  const results = await Promise.allSettled(
    (subscriptions ?? []).map(async (sub: { user_id: string; subscription: PushSubscriptionJSON }) => {
      // Only fire in the 15-min Dhaka window matching this user's chosen time.
      const chosen = timeByUser.get(sub.user_id) ?? '08:00'
      const [ch, cm] = chosen.split(':').map(Number)
      if (!Number.isFinite(ch)) return
      if (ch !== dhakaHour || Math.floor((cm || 0) / 15) * 15 !== nowWindow) return

      // Skip users who already got today's morning briefing.
      const { data: alreadySent } = await supabase
        .from('notification_queue')
        .select('id')
        .eq('user_id', sub.user_id)
        .eq('notification_type', 'morning_briefing')
        .gte('sent_at', startOfDhakaDay)
        .limit(1)
      if (alreadySent && alreadySent.length > 0) return

      const ctx = await getStudentContext(sub.user_id)
      if (!ctx) return

      const firstName = firstNameOf(ctx.student)
      const urgentCount = ctx.upcomingEvents.filter((e) => e.daysUntil <= 3).length

      let briefing = `You have ${urgentCount} urgent item${urgentCount !== 1 ? 's' : ''} today. Tap to see your plan.`

      try {
        const response = await groqWithFallback({
          messages: [
            {
              role: 'user',
              content: `Generate a one-sentence morning study motivation for ${firstName}, a ${ctx.student.semester} semester ${ctx.student.department} student who has ${urgentCount} upcoming deadlines. Be warm and specific. Max 15 words.`,
            },
          ],
          max_tokens: 50,
          temperature: 0.7,
        })
        briefing = response.choices[0].message.content ?? briefing
      } catch {
        // Use fallback
      }

      const title = `Hey ${firstName}! Good morning ☀️`
      const body = briefing

      try {
        await webpush.sendNotification(
          sub.subscription as Parameters<typeof webpush.sendNotification>[0],
          JSON.stringify({ title, body })
        )
      } catch {
        // Subscription may have expired — could delete it here
      }

      // Log to notification_queue (awaited — this row is ALSO the dedup guard,
      // so it must be flushed before the function returns).
      await supabase.from('notification_queue').insert({
        user_id: sub.user_id,
        title,
        body,
        scheduled_for: new Date().toISOString(),
        sent: true,
        sent_at: new Date().toISOString(),
        notification_type: 'morning_briefing',
      })
    })
  )

  const succeeded = results.filter((r) => r.status === 'fulfilled').length
  const failed = results.filter((r) => r.status === 'rejected').length

  return NextResponse.json({ succeeded, failed })
}
