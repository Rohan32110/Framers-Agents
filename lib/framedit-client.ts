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

  if (!key.startsWith('eyJ')) {
    throw new Error(
      `NEXT_PUBLIC_FRAMEDIT_SUPABASE_ANON_KEY looks wrong: does not start with eyJ. Make sure you are using the anon/public key, not a publishable key.`
    )
  }

  return createBrowserClient(url, key)
}
