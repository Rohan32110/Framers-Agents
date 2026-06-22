import { db } from '@/lib/db'
import { studentCache } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import { randomUUID } from 'crypto'

const CACHE_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours

export async function GET(request: Request) {
  const authHeader = request.headers.get('Authorization')
  if (!authHeader) {
    return Response.json({ error: 'No auth token' }, { status: 401 })
  }

  // 1. Try to get student ID from Framedit token (lightweight call)
  // We use a known user key derived from the token to look up cache.
  // The token is the Supabase JWT — we derive a stable cache key from its sub claim.
  let frameditUserId: string | null = null
  try {
    const parts = authHeader.replace('Bearer ', '').split('.')
    if (parts.length === 3) {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString())
      frameditUserId = payload.sub ?? null
    }
  } catch {
    // ignore — will fall through to fresh fetch
  }

  // 2. Check Neon cache
  if (frameditUserId) {
    try {
      const rows = await db
        .select()
        .from(studentCache)
        .where(eq(studentCache.framEditUserId, frameditUserId))
        .limit(1)

      if (rows.length > 0) {
        const row = rows[0]
        const ageMs = Date.now() - new Date(row.lastSyncedAt).getTime()
        if (ageMs < CACHE_TTL_MS) {
          // Return cached data — no Framedit call needed
          return Response.json(row.contextJson, { status: 200 })
        }
      }
    } catch (dbErr) {
      console.error('[cache] DB read error:', dbErr)
      // fall through to live fetch
    }
  }

  // 3. Cache miss or stale — fetch from Framedit
  try {
    const response = await fetch('https://www.framedit.tech/api/agent/student-context', {
      headers: {
        Authorization: authHeader,
        'x-agent-secret': process.env.AGENT_API_SECRET!,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    })

    const data = await response.json()
    if (!response.ok) {
      return Response.json(data, { status: response.status })
    }

    // Normalise name fields
    if (data?.student && !data.student.fullName && data.student.name) {
      data.student.fullName = data.student.name
    }

    // 4. Upsert into Neon cache
    if (frameditUserId) {
      try {
        const existing = await db
          .select({ id: studentCache.id })
          .from(studentCache)
          .where(eq(studentCache.framEditUserId, frameditUserId))
          .limit(1)

        if (existing.length > 0) {
          await db
            .update(studentCache)
            .set({ contextJson: data, lastSyncedAt: new Date() })
            .where(eq(studentCache.framEditUserId, frameditUserId))
        } else {
          await db.insert(studentCache).values({
            id: randomUUID(),
            framEditUserId: frameditUserId,
            contextJson: data,
            lastSyncedAt: new Date(),
          })
        }
      } catch (dbWriteErr) {
        console.error('[cache] DB write error:', dbWriteErr)
        // Non-fatal — still return data
      }
    }

    return Response.json(data, { status: 200 })
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    return Response.json({ error: 'Proxy fetch failed', detail }, { status: 502 })
  }
}
