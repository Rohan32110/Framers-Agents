/**
 * Client-side chat history store (localStorage).
 *
 * Holds multiple named conversations so the user can revisit past chats like
 * ChatGPT — a sessions index plus one blob per session. Everything is local to
 * the device; no auth or server round-trips, so it works instantly and offline.
 */

export interface StoredMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string // ISO
  structured?: unknown
  showFeedback?: boolean
}

export interface ChatSession {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  messages: StoredMessage[]
}

const INDEX_KEY = 'framer-chat-sessions'
const SESSION_PREFIX = 'framer-chat-session:'
const MAX_SESSIONS = 30
const MAX_MESSAGES_PER_SESSION = 100

interface SessionMeta {
  id: string
  title: string
  createdAt: string
  updatedAt: string
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback
  try { return JSON.parse(raw) as T } catch { return fallback }
}

function readIndex(): SessionMeta[] {
  if (typeof window === 'undefined') return []
  return safeParse<SessionMeta[]>(window.localStorage.getItem(INDEX_KEY), [])
}

function writeIndex(index: SessionMeta[]) {
  if (typeof window === 'undefined') return
  try { window.localStorage.setItem(INDEX_KEY, JSON.stringify(index)) } catch { /* quota */ }
}

/** All sessions, newest first (metadata only — no message bodies). */
export function listSessions(): SessionMeta[] {
  return readIndex().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

/** Load a full session (with messages) by id, or null. */
export function loadSession(id: string): ChatSession | null {
  if (typeof window === 'undefined') return null
  return safeParse<ChatSession | null>(window.localStorage.getItem(SESSION_PREFIX + id), null)
}

/** Derive a short title from the first user message. */
function deriveTitle(messages: StoredMessage[]): string {
  const firstUser = messages.find((m) => m.role === 'user')
  if (!firstUser) return 'New chat'
  const t = firstUser.content.trim().replace(/\s+/g, ' ')
  return t.length > 42 ? t.slice(0, 42) + '…' : t || 'New chat'
}

/**
 * Persist a session. Trims messages, updates the index, evicts the oldest
 * session if over the cap. Returns the (possibly updated) title.
 */
export function saveSession(id: string, messages: StoredMessage[]): string {
  if (typeof window === 'undefined') return 'New chat'
  const trimmed = messages.filter((m) => m.id !== 'welcome').slice(-MAX_MESSAGES_PER_SESSION)
  if (trimmed.length === 0) return 'New chat'

  const index = readIndex()
  const existing = index.find((s) => s.id === id)
  const now = new Date().toISOString()
  const title = existing?.title && existing.title !== 'New chat' ? existing.title : deriveTitle(trimmed)

  const session: ChatSession = {
    id,
    title,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    messages: trimmed,
  }
  try {
    window.localStorage.setItem(SESSION_PREFIX + id, JSON.stringify(session))
  } catch { /* quota — skip */ }

  const meta: SessionMeta = { id, title, createdAt: session.createdAt, updatedAt: now }
  const nextIndex = [meta, ...index.filter((s) => s.id !== id)]

  // Evict oldest beyond the cap.
  while (nextIndex.length > MAX_SESSIONS) {
    const oldest = nextIndex.pop()
    if (oldest) {
      try { window.localStorage.removeItem(SESSION_PREFIX + oldest.id) } catch { /* ignore */ }
    }
  }
  writeIndex(nextIndex)
  return title
}

/** Delete a single session. */
export function deleteSession(id: string) {
  if (typeof window === 'undefined') return
  try { window.localStorage.removeItem(SESSION_PREFIX + id) } catch { /* ignore */ }
  writeIndex(readIndex().filter((s) => s.id !== id))
}

/** Create a fresh session id. */
export function newSessionId(): string {
  return (typeof crypto !== 'undefined' && crypto.randomUUID)
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}
