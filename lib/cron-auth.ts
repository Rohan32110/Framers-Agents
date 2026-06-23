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
