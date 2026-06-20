import { NextRequest, NextResponse } from 'next/server'

/**
 * Server-side proxy to framedit.tech to avoid CORS issues.
 * The browser calls this route; this route calls framedit.tech server-to-server.
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  if (!authHeader) {
    return NextResponse.json({ error: 'Missing authorization header' }, { status: 401 })
  }

  // Debug: log the issuer of the JWT so we can confirm it matches Framedit's Supabase project
  try {
    const tokenPayload = authHeader.replace('Bearer ', '').split('.')[1]
    if (tokenPayload) {
      const decoded = JSON.parse(Buffer.from(tokenPayload, 'base64').toString('utf-8'))
      console.log('[v0] proxy token iss:', decoded.iss, '| sub:', decoded.sub, '| exp:', new Date((decoded.exp ?? 0) * 1000).toISOString())
    }
  } catch { /* ignore decode errors */ }

  try {
    const upstream = await fetch('https://framedit.tech/api/agent/student-context', {
      method: 'GET',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
        ...(process.env.AGENT_API_SECRET
          ? { 'x-agent-secret': process.env.AGENT_API_SECRET }
          : {}),
      },
      // Follow redirects server-side — fine for server → server
      redirect: 'follow',
      cache: 'no-store',
    })

    const text = await upstream.text()

    if (!upstream.ok) {
      console.log('[v0] framedit proxy error', upstream.status, text)
      return NextResponse.json(
        { error: `Framedit returned ${upstream.status}`, detail: text },
        { status: upstream.status }
      )
    }

    let data: unknown
    try {
      data = JSON.parse(text)
    } catch {
      console.log('[v0] framedit proxy: non-JSON response', text.slice(0, 200))
      return NextResponse.json({ error: 'Non-JSON response from Framedit', raw: text }, { status: 502 })
    }

    return NextResponse.json(data)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.log('[v0] framedit proxy fetch failed', msg)
    return NextResponse.json({ error: 'Proxy fetch failed', detail: msg }, { status: 502 })
  }
}
