import Groq from 'groq-sdk'

// Models in priority order. When one hits a rate limit (429) or is decommissioned
// the next is tried. Only active models as of mid-2025.
export const GROQ_MODELS = [
  'llama-3.3-70b-versatile',   // primary
  'llama-3.1-8b-instant',      // fast fallback
  'mixtral-8x7b-32768',        // alternative
  'gemma2-9b-it',              // Google model
  'llama3-70b-8192',           // legacy stable
  'llama3-8b-8192',            // smallest fallback
]

let client: Groq | null = null

function getGroq(): Groq {
  if (!client) {
    client = new Groq({ apiKey: process.env.GROQ_API_KEY })
  }
  return client
}

export const groq = new Proxy({} as Groq, {
  get(_target, prop, receiver) {
    return Reflect.get(getGroq(), prop, receiver)
  },
})

type CreateParams = Parameters<Groq['chat']['completions']['create']>[0]

/**
 * Wraps groq.chat.completions.create with automatic model fallback.
 * If the primary model returns 429 (rate limit) or is unavailable, the next
 * model in GROQ_MODELS is tried transparently. The caller never sees the
 * model-switching — only a final error if ALL models are exhausted.
 */
export async function groqWithFallback(
  params: Omit<CreateParams, 'model'> & { model?: string }
): Promise<Groq.Chat.Completions.ChatCompletion> {
  const startModel = params.model ?? GROQ_MODELS[0]
  const startIdx = GROQ_MODELS.indexOf(startModel)
  const order = startIdx >= 0
    ? [...GROQ_MODELS.slice(startIdx), ...GROQ_MODELS.slice(0, startIdx)]
    : [startModel, ...GROQ_MODELS]

  let lastErr: unknown
  for (const model of order) {
    try {
      return await getGroq().chat.completions.create({ ...params, model } as CreateParams) as Groq.Chat.Completions.ChatCompletion
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status
      const code = (err as { error?: { code?: string }; code?: string })?.error?.code
        ?? (err as { code?: string })?.code
      const errMessage = (err as { message?: string })?.message ?? ''
      // Fall through on rate-limit (429), service-unavailable (503/529),
      // or model decommissioned (400 with code model_decommissioned or message containing "decommissioned")
      const isDecommissioned =
        (status === 400 && code === 'model_decommissioned') ||
        errMessage.toLowerCase().includes('decommissioned')
      if (status === 429 || status === 503 || status === 529 || isDecommissioned) {
        lastErr = err
        continue
      }
      throw err
    }
  }
  throw lastErr
}
