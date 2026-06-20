import { createBrowserClient } from '@supabase/auth-helpers-nextjs'

export function createFrameditClient() {
  const url = process.env.NEXT_PUBLIC_FRAMEDIT_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_FRAMEDIT_SUPABASE_ANON_KEY

  if (!url || !key) {
    throw new Error(
      'Missing NEXT_PUBLIC_FRAMEDIT_SUPABASE_URL or NEXT_PUBLIC_FRAMEDIT_SUPABASE_ANON_KEY'
    )
  }

  if (!url.startsWith('https://')) {
    throw new Error(
      `NEXT_PUBLIC_FRAMEDIT_SUPABASE_URL is malformed: "${url}". It must start with https://`
    )
  }

  if (!key.startsWith('eyJ') && !key.startsWith('sb_')) {
    throw new Error(
      `NEXT_PUBLIC_FRAMEDIT_SUPABASE_ANON_KEY looks wrong. Must be a valid Supabase anon key (eyJ... or sb_...)`
    )
  }

  return createBrowserClient(url, key)
}
