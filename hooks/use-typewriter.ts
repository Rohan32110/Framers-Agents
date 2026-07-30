'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * Reveals `text` a few characters at a time, batched per animation frame so
 * long replies stay smooth. Pass `enabled: false` (or set the reduced-motion
 * preference) to render the full string immediately — history and re-renders
 * must never replay the effect.
 *
 * `charsPerSecond` overrides the adaptive reply speed with a fixed, slower rate
 * — used for short status lines, where the adaptive rate would finish instantly.
 */
export function useTypewriter(text: string, enabled: boolean, charsPerSecond?: number) {
  const [shown, setShown] = useState(enabled ? '' : text)
  const frame = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (!enabled) {
      setShown(text)
      return
    }
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setShown(text)
      return
    }

    let i = 0
    let last = performance.now()

    const tick = (now: number) => {
      const elapsed = (now - last) / 1000
      last = now

      // Fast base rate, scaled up for long replies so a 2000-character answer
      // doesn't take three times as long to read out as a 600-character one.
      // A caller-supplied rate opts out of that scaling entirely.
      const remaining = text.length - i
      const rate = charsPerSecond ?? 420 + Math.max(0, remaining - 400) * 1.6
      let step = Math.max(charsPerSecond ? 1 : 2, Math.round(elapsed * rate))

      // Land on a word boundary when close to one, so text appears word-by-word
      // rather than mid-word — much easier to read at speed. Skipped for a fixed
      // slow rate, where character-by-character is the intended effect.
      if (!charsPerSecond) {
        const nextSpace = text.indexOf(' ', i + step)
        if (nextSpace !== -1 && nextSpace - (i + step) <= 3) step = nextSpace - i + 1
      }

      i = Math.min(text.length, i + step)
      setShown(text.slice(0, i))
      if (i < text.length) frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)

    return () => {
      if (frame.current !== undefined) cancelAnimationFrame(frame.current)
    }
  }, [text, enabled, charsPerSecond])

  return shown
}
