import { db } from '@/lib/db'
import { studentCache, automationLog } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { NextResponse } from 'next/server'

/**
 * Midnight Framedit sync cron.
 * Runs at 00:00 UTC daily. Refreshes every student's cached context from Framedit
 * using their stored access token (or re-uses the cache key to trigger a fresh proxy fetch).
 *
 * Because we can't re-use Supabase JWT tokens server-side (they are user-bound and short-lived),
 * this cron marks each cache row as stale (sets lastSyncedAt to epoch) so the NEXT
 * page load by each user triggers a fresh Framedit fetch and re-caches it.
 *
 * For production: store refresh tokens and use them here directly.
 */
export async function GET(request: Request) {
  const cronSecret = request.headers.get('x-cron-secret')
  if (cronSecret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  try {
    // Mark all cached entries as stale so the next user visit triggers a re-fetch
    const rows = await db.select({ id: studentCache.id, framEditUserId: studentCache.framEditUserId }).from(studentCache)

    if (rows.length === 0) {
      return NextResponse.json({ message: 'No cached users to sync', synced: 0 })
    }

    // Set lastSyncedAt to 25 hours ago to force re-fetch on next page load
    const staleDate = new Date(Date.now() - 25 * 60 * 60 * 1000)
    await db.update(studentCache).set({ lastSyncedAt: staleDate })

    // Log each sync
    await Promise.allSettled(
      rows.map((row) =>
        db.insert(automationLog).values({
          framEditUserId: row.framEditUserId,
          actionType: 'framedit_sync',
          payload: { action: 'marked_stale', triggeredBy: 'midnight_cron' },
          status: 'success',
        })
      )
    )

    return NextResponse.json({ synced: rows.length, message: 'All caches marked stale — will refresh on next user visit' })
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: detail }, { status: 500 })
  }
}
