import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

export async function PATCH(request: Request) {
  const supabase = createRouteHandlerClient({ cookies })
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  const { weakTopics, confusion, preference } = body

  // Fetch existing memory
  const { data: existing } = await supabase
    .from('agent_memory')
    .select('*')
    .eq('user_id', user.id)
    .single()

  const newWeakTopics = Array.from(
    new Set([...(existing?.weak_topics ?? []), ...(weakTopics ?? [])])
  )

  const pastConfusions = existing?.past_confusions ?? []
  if (confusion) {
    pastConfusions.push({ confusion, timestamp: new Date().toISOString() })
  }

  const studyPreferences = {
    ...(existing?.study_preferences ?? {}),
    ...(preference ?? {}),
  }

  const { error: upsertError } = await supabase.from('agent_memory').upsert(
    {
      user_id: user.id,
      weak_topics: newWeakTopics,
      past_confusions: pastConfusions,
      study_preferences: studyPreferences,
      total_sessions: (existing?.total_sessions ?? 0) + 1,
      last_active: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  )

  if (upsertError) {
    return NextResponse.json({ error: upsertError.message }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}
