import { createSupabaseAdminClient } from '@/lib/supabase/server'
import { userIdFromBearer } from '@/lib/cron-auth'
import { NextResponse } from 'next/server'

/**
 * POST /api/agent/push-subscribe — store the browser's Web Push subscription.
 *
 * Auth: the Framedit Supabase JWT in the Authorization header (Bearer …), the
 * same scheme as every other route. The subscription is keyed by the JWT `sub`
 * (== framEditUserId) in the app project's push_subscriptions table.
 */
export async function POST(request: Request) {
  const userId = await userIdFromBearer(request.headers.get('Authorization'))
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json().catch(() => ({}))
  const { subscription } = body
  if (!subscription) {
    return NextResponse.json({ error: 'Missing subscription object' }, { status: 400 })
  }

  const supabase = await createSupabaseAdminClient()
  const { error: upsertError } = await supabase
    .from('push_subscriptions')
    .upsert({ user_id: userId, subscription }, { onConflict: 'user_id' })

  if (upsertError) {
    return NextResponse.json({ error: upsertError.message }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
