"use client"

import { useEffect, useState } from "react"
import { MoonIcon, SunIcon } from "lucide-react"
import { Button } from "@/components/ui/button"

const STORAGE_KEY = "framer-theme"

/**
 * Light/dark switch. The initial class is applied by the inline script in
 * `app/layout.tsx` before first paint, so this only has to read the resulting
 * state on mount — never assume a value during SSR or the markup will mismatch.
 */
export function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null)

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"))
  }, [])

  function toggle() {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle("dark", next)
    try {
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light")
    } catch {
      /* private mode — the toggle still works for this session */
    }
  }

  return (
    <Button
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      onClick={toggle}
      size="icon-sm"
      variant="ghost"
    >
      {/* Render nothing until mounted so SSR and client agree. */}
      {dark === null ? (
        <span className="size-4" />
      ) : dark ? (
        <SunIcon />
      ) : (
        <MoonIcon />
      )}
    </Button>
  )
}
