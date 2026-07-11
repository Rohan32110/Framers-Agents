import Groq from 'groq-sdk'

// Models in priority order. When one hits a rate limit (429) or is decommissioned
// the next is tried. VERIFIED LIVE + tool-calling-capable via the Groq /models
// endpoint (2026-06). Do NOT add models that aren't returned by that endpoint —
// decommissioned models (mixtral-8x7b, gemma2-9b-it, llama3-70b-8192, llama3-8b-8192)
// caused the fallback chain to exhaust dead models and fail every request.
export const GROQ_MODELS = [
  'llama-3.3-70b-versatile',                      // primary — strong, reliable, tool-calling confirmed
  'meta-llama/llama-4-scout-17b-16e-instruct',    // fast + capable, tool-calling confirmed
  'meta-llama/llama-4-maverick-17b-128e-instruct',// larger Llama 4 fallback
  'qwen/qwen3-32b',                               // alternative architecture
  'llama-3.1-70b-versatile',                      // proven reliable fallback
  'llama-3.1-8b-instant',                         // fastest, last resort
]

/**
 * All configured Groq API keys, in priority order. Each key has its OWN
 * rate-limit bucket, so on a 429 we rotate keys (not just models) to keep going.
 * The extra keys are optional — only the ones actually set are used.
 */
function getApiKeys(): string[] {
  const raw = [
    process.env.GROQ_API_KEY,
    process.env.GROQ_API_KEY_2,
    process.env.GROQ_API_KEY_3,
    process.env.GROQ_API_KEY_4,
  ].filter((k): k is string => typeof k === 'string' && k.length > 0)
  // De-dupe (the .env sometimes repeats the same key) while preserving order.
  return Array.from(new Set(raw))
}

const clients = new Map<string, Groq>()

function clientForKey(apiKey: string): Groq {
  let c = clients.get(apiKey)
  if (!c) {
    c = new Groq({ apiKey })
    clients.set(apiKey, c)
  }
  return c
}

/** Default client (first key) — used by the `groq` proxy for direct calls. */
function getGroq(): Groq {
  const keys = getApiKeys()
  return clientForKey(keys[0] ?? process.env.GROQ_API_KEY ?? '')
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
  const modelOrder = startIdx >= 0
    ? [...GROQ_MODELS.slice(startIdx), ...GROQ_MODELS.slice(0, startIdx)]
    : [startModel, ...GROQ_MODELS]

  const keys = getApiKeys()
  const keyList = keys.length > 0 ? keys : ['']

  let lastErr: unknown
  // Iterate over (model × key) pairs. Each API key has a SEPARATE rate-limit
  // bucket, so on a 429 we first try the same model with the next key, then
  // move to the next model. This is what stops a single exhausted key from
  // killing every request ("Sorry — I hit a snag").
  for (const model of modelOrder) {
    for (const apiKey of keyList) {
      const client = apiKey ? clientForKey(apiKey) : getGroq()
      try {
        return await client.chat.completions.create({ ...params, model } as CreateParams) as Groq.Chat.Completions.ChatCompletion
      } catch (err: unknown) {
        const status = (err as { status?: number })?.status
        const code = (err as { error?: { code?: string }; code?: string })?.error?.code
          ?? (err as { code?: string })?.code
        const errMessage = (err as { message?: string })?.message ?? ''

        // A `tool_use_failed` means the model emitted a malformed/invalid tool
        // call (e.g. an out-of-enum argument). Not an availability problem —
        // recover gracefully by re-running the SAME model+key with tools off so
        // it produces a normal text answer instead of leaking a raw 400.
        const isToolUseFailed =
          code === 'tool_use_failed' || errMessage.toLowerCase().includes('tool call validation failed')
        if (isToolUseFailed && params.tools) {
          return await client.chat.completions.create({
            ...params,
            model,
            tools: undefined,
            tool_choice: undefined,
          } as CreateParams) as Groq.Chat.Completions.ChatCompletion
        }

        // Rate-limit (429) / auth (401, e.g. a bad key) → try the next KEY on
        // the same model. Service-unavailable (503/529) / not-found (404) /
        // decommissioned → the whole model is down, so break to the next MODEL.
        // For any other unexpected HTTP error, also break to next model rather
        // than crashing — a single bad model should never kill the whole chain.
        const isDecommissioned =
          (status === 400 && code === 'model_decommissioned') ||
          errMessage.toLowerCase().includes('decommissioned')
        const isModelDown =
          status === 503 || status === 529 || status === 404 || isDecommissioned
        if (status === 429 || status === 401) {
          lastErr = err
          continue // next key
        }
        if (isModelDown) {
          lastErr = err
          break // next model
        }
        // Unknown error (e.g. 400 non-tool, 422) — break to next model rather
        // than propagating immediately; last model exhausted will re-throw below.
        if (typeof status === 'number' && status >= 400) {
          lastErr = err
          break // next model
        }
        throw err
      }
    }
  }
  throw lastErr
}
