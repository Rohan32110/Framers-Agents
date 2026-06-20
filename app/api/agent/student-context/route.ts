import { createSupabaseServerClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { getStudentContext } from '@/lib/agent/context'

export async function GET() {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const ctx = await getStudentContext(user.id)

  if (!ctx) {
    return NextResponse.json({ error: 'Could not load student context' }, { status: 500 })
  }

  return NextResponse.json(ctx)
}
