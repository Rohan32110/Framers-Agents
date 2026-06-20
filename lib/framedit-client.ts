import { createBrowserClient } from '@supabase/auth-helpers-nextjs'

export function createFrameditClient() {
  const url = process.env.NEXT_PUBLIC_FRAMEDIT_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_FRAMEDIT_SUPABASE_ANON_KEY

  if (!url || !key) {
    throw new Error(
      'Missing NEXT_PUBLIC_FRAMEDIT_SUPABASE_URL or NEXT_PUBLIC_FRAMEDIT_SUPABASE_ANON_KEY'
    )
  }

  return createBrowserClient(url, key)
}
