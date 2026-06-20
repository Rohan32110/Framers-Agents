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

  try {
    const upstream = await fetch('https://framedit.tech/api/agent/student-context', {
      method: 'GET',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
        ...(process.env.NEXT_PUBLIC_AGENT_API_SECRET
          ? { 'x-agent-secret': process.env.NEXT_PUBLIC_AGENT_API_SECRET }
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
