import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import Groq from 'groq-sdk'
import { getStudentContext } from '@/lib/agent/context'
import { webpush } from '@/lib/web-push'

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

export async function GET(request: Request) {
  const cronSecret = request.headers.get('x-cron-secret')
  if (cronSecret !== process.env.CRON_SECRET) {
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

  const results = await Promise.allSettled(
    (subscriptions ?? []).map(async (sub: { user_id: string; subscription: PushSubscriptionJSON }) => {
      const ctx = await getStudentContext(sub.user_id)
      if (!ctx) return

      const firstName = ctx.student.fullName.split(' ')[0]
      const urgentCount = ctx.upcomingEvents.filter((e) => e.daysUntil <= 3).length

      let briefing = `You have ${urgentCount} urgent item${urgentCount !== 1 ? 's' : ''} today. Tap to see your plan.`

      try {
        const response = await groq.chat.completions.create({
          model: 'llama-3.3-70b-versatile',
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

      // Log to notification_queue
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
