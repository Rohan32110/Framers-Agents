/**
 * Authorize a cron request.
 *
 * Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. We also accept a
 * custom `x-cron-secret` header for manual/local triggering. Returns true only
 * when CRON_SECRET is configured and one of the headers matches it.
 */
export function isAuthorizedCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false

  const authHeader = request.headers.get('authorization')
  if (authHeader === `Bearer ${secret}`) return true

  return request.headers.get('x-cron-secret') === secret
}

import { createClient } from '@supabase/supabase-js'

/**
 * Verify a Supabase JWT from an `Authorization: Bearer <jwt>` header and return
 * the authenticated user id (== framEditUserId), or null if the token is
 * missing, malformed, expired, or has an invalid signature.
 *
 * This calls the Framedit Supabase Auth server (`auth.getUser(token)`), which
 * validates the token's signature and expiry server-side. Unlike a bare base64
 * decode of the `sub` claim, a forged token cannot pass this check.
 */
export async function userIdFromBearer(authHeader: string | null): Promise<string | null> {
  if (!authHeader) return null
  const token = authHeader.replace('Bearer ', '').trim()
  if (!token || token.split('.').length !== 3) return null

  const url = process.env.NEXT_PUBLIC_FRAMEDIT_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_FRAMEDIT_SUPABASE_ANON_KEY
  if (!url || !key) return null

  try {
    const supabase = createClient(url, key, { auth: { persistSession: false } })
    const { data, error } = await supabase.auth.getUser(token)
    if (error || !data?.user) return null
    return data.user.id
  } catch {
    return null
  }
}
