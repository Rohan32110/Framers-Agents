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

    const data = await response.json()
    console.log('[proxy] Framedit status:', response.status)
    console.log('[proxy] Framedit response:', JSON.stringify(data))
    return Response.json(data, { status: response.status })
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    return Response.json({ error: 'Proxy fetch failed', detail }, { status: 502 })
  }
}
