/** Shared email helpers. */

const DEFAULT_FROM = 'Framer Agent <onboarding@resend.dev>'

/**
 * Resolve a valid `from` address for outgoing mail.
 *
 * Guards against the `501 Bad sender address syntax` we hit in production: the
 * SMTP_FROM env var was stored with stray wrapping quotes (e.g. shell-style
 * `'"Framer Agent" <x>'`), which SMTP rejects. We trim, strip a single layer of
 * wrapping single/double quotes, and require an `@`; otherwise fall back to a
 * known-good sender.
 */
export function resolveFrom(raw = process.env.SMTP_FROM): string {
  let v = (raw ?? '').trim()
  // Strip one layer of wrapping quotes if the WHOLE value is quoted.
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    v = v.slice(1, -1).trim()
  }
  // Must contain an address. Accept either "Name <a@b>" or bare "a@b".
  if (!v || !v.includes('@')) return DEFAULT_FROM
  return v
}
