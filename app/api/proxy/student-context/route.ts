async function fetchWithAuth(url: string, authHeader: string, depth = 0): Promise<Response> {
  const response = await fetch(url, {
    headers: {
      Authorization: authHeader,
      'x-agent-secret': process.env.AGENT_API_SECRET!,
      'Content-Type': 'application/json',
    },
    // Detect redirects ourselves so we can re-attach the Authorization header.
    // fetch() strips Authorization across redirects, which makes Framedit see "No token provided".
    redirect: 'manual',
    cache: 'no-store',
  })

  // Follow up to 5 redirects manually, preserving the Authorization header
  if ([301, 302, 303, 307, 308].includes(response.status) && depth < 5) {
    const location = response.headers.get('location')
    if (location) {
      const nextUrl = new URL(location, url).toString()
      console.log('[v0] proxy following redirect to:', nextUrl)
      return fetchWithAuth(nextUrl, authHeader, depth + 1)
    }
  }

  return response
}

export async function GET(request: Request) {
  const authHeader = request.headers.get('Authorization')
  console.log('[v0] Proxy received auth header:', !!authHeader)

  if (!authHeader) {
    return Response.json({ error: 'No auth token' }, { status: 401 })
  }

  try {
    const response = await fetchWithAuth(
      'https://framedit.tech/api/agent/student-context',
      authHeader
    )

    console.log('[v0] Framedit response status:', response.status)
    const text = await response.text()
    console.log('[v0] Framedit response body:', text.substring(0, 200))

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
