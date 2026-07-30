'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/** Px from the bottom still counted as "at the bottom". */
const BOTTOM_THRESHOLD = 64

/**
 * Keeps a scroll container pinned to the bottom while content streams in, and
 * releases the moment the user scrolls up so their reading position is never
 * yanked away. Returning to the bottom re-arms it.
 *
 * Returns the container ref plus `pinned` (whether auto-scroll is active) and
 * `scrollToBottom` for a "jump to latest" affordance.
 */
export function useStickToBottom<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [pinned, setPinned] = useState(true)

  // The follow loop reads this synchronously; React state would lag a frame
  // behind and keep scrolling after the user has already grabbed the bar.
  const pinnedRef = useRef(true)
  const setPinnedBoth = useCallback((v: boolean) => {
    pinnedRef.current = v
    setPinned(v)
  }, [])

  const scrollToBottom = useCallback(
    (behavior: ScrollBehavior = 'smooth') => {
      const el = ref.current
      if (!el) return
      setPinnedBoth(true)
      el.scrollTo({ top: el.scrollHeight, behavior })
    },
    [setPinnedBoth],
  )

  // User intent — wheel up, touch drag down, or Page/Arrow keys — releases the
  // pin immediately. These fire before any scroll event, so there is no window
  // where the follow loop can fight the user.
  useEffect(() => {
    const el = ref.current
    if (!el) return

    const atBottom = () =>
      el.scrollHeight - el.scrollTop - el.clientHeight <= BOTTOM_THRESHOLD

    const onWheel = (e: WheelEvent) => {
      if (e.deltaY < 0) setPinnedBoth(false)
      else if (atBottom()) setPinnedBoth(true)
    }

    let touchY = 0
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? 0
    }
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY ?? 0
      if (y > touchY) setPinnedBoth(false)
      touchY = y
    }
    const onTouchEnd = () => {
      if (atBottom()) setPinnedBoth(true)
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'PageUp', 'Home'].includes(e.key)) setPinnedBoth(false)
    }

    // Scroll is the fallback signal (scrollbar drags, programmatic jumps):
    // only ever used to RE-ARM once the user is back at the bottom.
    const onScroll = () => {
      if (atBottom()) setPinnedBoth(true)
    }

    el.addEventListener('wheel', onWheel, { passive: true })
    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: true })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    el.addEventListener('keydown', onKeyDown)
    el.addEventListener('scroll', onScroll, { passive: true })

    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('keydown', onKeyDown)
      el.removeEventListener('scroll', onScroll)
    }
  }, [setPinnedBoth])

  /**
   * Follow content growth while pinned. A ResizeObserver beats an
   * effect-on-messages: the typewriter grows the DOM continuously between
   * renders, which no dependency array can track.
   *
   * Set up ONCE — it reads `pinnedRef` each tick rather than re-subscribing on
   * every pin change, and it jumps with `scrollTop` (never `scrollTo`) so it
   * cannot interrupt a user gesture already in flight.
   */
  useEffect(() => {
    const el = ref.current
    if (!el) return

    const follow = () => {
      if (!pinnedRef.current) return
      el.scrollTop = el.scrollHeight
    }

    const observer = new ResizeObserver(follow)
    observer.observe(el)
    for (const child of Array.from(el.children)) observer.observe(child)

    const mutation = new MutationObserver(() => {
      for (const child of Array.from(el.children)) observer.observe(child)
      follow()
    })
    mutation.observe(el, { childList: true, subtree: true, characterData: true })

    return () => {
      observer.disconnect()
      mutation.disconnect()
    }
  }, [])

  return { ref, pinned, scrollToBottom }
}
