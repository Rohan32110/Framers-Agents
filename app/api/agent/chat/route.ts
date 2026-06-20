import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import Groq from 'groq-sdk'
import { getStudentContext } from '@/lib/agent/context'
import { buildSystemPrompt } from '@/lib/agent/system-prompt'
import { agentTools, executeToolCall, ToolArgs } from '@/lib/agent/tools'

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export async function POST(request: Request) {
  const supabase = createRouteHandlerClient({ cookies })
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: { message: string; conversationHistory: ChatMessage[] }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  const { message, conversationHistory = [] } = body

  if (!message?.trim()) {
    return NextResponse.json({ error: 'Message is required' }, { status: 400 })
  }

  // Fetch fresh student context for every turn
  const ctx = await getStudentContext(user.id)
  if (!ctx) {
    return NextResponse.json({ error: 'Could not load student context' }, { status: 500 })
  }

  const systemPrompt = buildSystemPrompt(ctx)

  const systemMessage = { role: 'system' as const, content: systemPrompt }
  const userMessage = { role: 'user' as const, content: message }

  // Build message chain including conversation history
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const messages: any[] = [
    systemMessage,
    ...conversationHistory.slice(-20), // keep last 20 turns for context
    userMessage,
  ]

  // Save user message to DB
  await supabase.from('agent_conversations').insert({
    user_id: user.id,
    role: 'user',
    content: message,
  })

  // Agentic loop
  let finalResponse = ''
  const memoryUpdates: { weakTopics?: string[]; confusion?: string; preference?: Record<string, unknown> } = {}

  try {
    while (true) {
      const response = await groq.chat.completions.create({
        model: 'llama-3.3-70b-versatile',
        messages,
        tools: agentTools,
        tool_choice: 'auto',
        max_tokens: 1024,
        temperature: 0.7,
      })

      const choice = response.choices[0]

      if (choice.finish_reason === 'tool_calls' && choice.message.tool_calls) {
        messages.push(choice.message)

        for (const toolCall of choice.message.tool_calls) {
          const toolArgs = JSON.parse(toolCall.function.arguments || '{}') as ToolArgs
          const result = executeToolCall(toolCall.function.name, toolArgs, ctx)

          // Capture memory update args
          if (toolCall.function.name === 'update_memory') {
            if (toolArgs.weakTopics) memoryUpdates.weakTopics = toolArgs.weakTopics
            if (toolArgs.confusion) memoryUpdates.confusion = toolArgs.confusion
            if (toolArgs.preference) memoryUpdates.preference = toolArgs.preference as Record<string, unknown>
          }

          messages.push({
            role: 'tool',
            tool_call_id: toolCall.id,
            content: JSON.stringify(result),
          })
        }
      } else {
        finalResponse = choice.message.content ?? ''
        break
      }
    }
  } catch (groqError) {
    console.error('[Framer Agent] Groq error:', groqError)
    finalResponse = "I'm having trouble thinking right now. Try again in a moment."
  }

  // Save assistant response
  await supabase.from('agent_conversations').insert({
    user_id: user.id,
    role: 'assistant',
    content: finalResponse,
  })

  // Update agent memory asynchronously (non-blocking)
  const hasMemoryUpdates =
    (memoryUpdates.weakTopics && memoryUpdates.weakTopics.length > 0) ||
    memoryUpdates.confusion ||
    memoryUpdates.preference

  if (hasMemoryUpdates) {
    const existing = await supabase
      .from('agent_memory')
      .select('*')
      .eq('user_id', user.id)
      .single()

    const existingData = existing.data
    const newWeakTopics = Array.from(
      new Set([...(existingData?.weak_topics ?? []), ...(memoryUpdates.weakTopics ?? [])])
    )
    const pastConfusions = existingData?.past_confusions ?? []
    if (memoryUpdates.confusion) {
      pastConfusions.push({ confusion: memoryUpdates.confusion, timestamp: new Date().toISOString() })
    }

    await supabase.from('agent_memory').upsert(
      {
        user_id: user.id,
        weak_topics: newWeakTopics,
        past_confusions: pastConfusions,
        study_preferences: {
          ...(existingData?.study_preferences ?? {}),
          ...(memoryUpdates.preference ?? {}),
        },
        total_sessions: (existingData?.total_sessions ?? 0) + 1,
        last_active: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    )
  } else {
    // Still update last_active + session count
    await supabase.from('agent_memory').upsert(
      {
        user_id: user.id,
        last_active: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    )
  }

  return NextResponse.json({ response: finalResponse })
}
