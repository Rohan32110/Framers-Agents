import Groq from 'groq-sdk'

/**
 * Shared Groq client, created lazily on first use.
 *
 * The Groq SDK constructor throws when GROQ_API_KEY is missing, so we defer
 * construction until a request actually needs it. This keeps module import
 * (and Next.js build-time page-data collection) from failing in environments
 * where the key isn't present.
 */
let client: Groq | null = null

function getGroq(): Groq {
  if (!client) {
    client = new Groq({ apiKey: process.env.GROQ_API_KEY })
  }
  return client
}

/**
 * Proxy that forwards property access to the lazily-created client, so call
 * sites can keep using `groq.chat.completions.create(...)` unchanged.
 */
export const groq = new Proxy({} as Groq, {
  get(_target, prop, receiver) {
    return Reflect.get(getGroq(), prop, receiver)
  },
})
