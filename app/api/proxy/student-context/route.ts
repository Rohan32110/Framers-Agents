export async function GET(request: Request) {
  const authHeader = request.headers.get('Authorization')

  if (!authHeader) {
    return Response.json({ error: 'No auth token' }, { status: 401 })
  }

  try {
    // Use the www host directly — framedit.tech 307-redirects to www and that strips auth headers
    const response = await fetch('https://www.framedit.tech/api/agent/student-context', {
      headers: {
        Authorization: authHeader,
        'x-agent-secret': process.env.AGENT_API_SECRET!,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    })

    const text = await response.text()

    if (!response.ok) {
      return Response.json(
        { error: 'Framedit request failed', status: response.status, detail: text },
        { status: response.status }
      )
    }

    try {
      return Response.json(JSON.parse(text), { status: 200 })
    } catch {
      return Response.json({ error: 'Non-JSON response from Framedit' }, { status: 502 })
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    return Response.json({ error: 'Proxy fetch failed', detail }, { status: 502 })
  }
}
