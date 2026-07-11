'use client'

import { useState, useEffect } from 'react'

/**
 * Dark/light theme toggle backed by the `dark` class on <html> and persisted to
 * localStorage (`framer-theme`). Shared by the app shell (mobile header) and the
 * Preferences page so both stay in sync.
 */
export function useTheme() {
  const [dark, setDark] = useState(false)

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'))
  }, [])

  function toggle() {
    const next = !dark
    setDark(next)
    if (next) {
      document.documentElement.classList.add('dark')
      localStorage.setItem('framer-theme', 'dark')
    } else {
      document.documentElement.classList.remove('dark')
      localStorage.setItem('framer-theme', 'light')
    }
  }

  return { dark, toggle }
}
