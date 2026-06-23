import { createSupabaseServerClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: messages } = await supabase
      .from('agent_conversations')
      .select('*')
      .eq('user_id', user.id)
      .in('role', ['user', 'assistant'])
      .order('created_at', { ascending: true })
      .limit(20)

    return NextResponse.json({ messages: messages || [] })
  } catch (error: unknown) {
    console.error('[conversations] error:', error)
    return NextResponse.json({ messages: [] })
  }
}
