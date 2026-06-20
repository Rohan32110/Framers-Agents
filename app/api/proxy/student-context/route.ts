export async function GET(request: Request) {
  const authHeader = request.headers.get('Authorization')

  if (!authHeader) {
    return Response.json({ error: 'No auth token' }, { status: 401 })
  }

  try {
    const response = await fetch(
      'https://framedit.tech/api/agent/student-context',
      {
        headers: {
          'Authorization': authHeader,
          'x-agent-secret': process.env.AGENT_API_SECRET!,
          'Content-Type': 'application/json',
        },
      }
    )

    // Read body ONCE only
    const data = await response.json()

    // Return it with the same status Framedit returned
    return Response.json(data, { status: response.status })

  } catch (error: any) {
    return Response.json(
      { error: 'Proxy fetch failed', detail: error.message },
      { status: 502 }
    )
  }
}
