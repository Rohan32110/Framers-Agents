import { NextRequest, NextResponse } from 'next/server'

/**
 * Server-side proxy to framedit.tech to avoid CORS issues.
 * The browser calls this route; this route calls framedit.tech server-to-server.
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization')
  console.log('[v0] Proxy received auth header:', !!authHeader)
  if (!authHeader) {
    return NextResponse.json({ error: 'Missing authorization header' }, { status: 401 })
  }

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

    console.log('[v0] Framedit response status:', upstream.status)
    const text = await upstream.text()
    const body = await upstream.clone().text()
    console.log('[v0] Framedit response body:', body.substring(0, 200))

    if (!upstream.ok) {
      return NextResponse.json(
        { error: `Framedit returned ${upstream.status}`, detail: text },
        { status: upstream.status }
      )
    }

    let data: unknown
    try {
      data = JSON.parse(text)
    } catch {
      return NextResponse.json({ error: 'Non-JSON response from Framedit' }, { status: 502 })
    }

    return NextResponse.json(data)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: 'Proxy fetch failed', detail: msg }, { status: 502 })
  }
}
