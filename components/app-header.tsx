"use client"

import { usePathname } from "next/navigation"
import Link from "next/link"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { NavUser } from "@/components/nav-user"
import { ThemeToggle } from "@/components/theme-toggle"
import { MenuIcon, SendIcon } from "lucide-react"

const ROUTE_LABELS: Record<string, string> = {
  "/framer-agent": "Home",
  "/framer-agent/chat": "Ask Framer",
  "/framer-agent/progress": "Syllabus",
  "/framer-agent/knowledge-graph": "Knowledge Map",
  "/framer-agent/calendar": "Schedule",
  "/framer-agent/workflows": "Workflows",
  "/framer-agent/notifications": "Alerts",
  "/framer-agent/settings": "Settings",
}

export function AppHeader({ onOpenNav }: { onOpenNav?: () => void }) {
  const pathname = usePathname()
  const pageLabel = ROUTE_LABELS[pathname] ?? "Framer"

  return (
    <header
      className={cn(
        "sticky top-0 z-40 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background/95 px-3 backdrop-blur sm:px-5",
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <Button
          aria-label="Open navigation"
          className="md:hidden"
          onClick={onOpenNav}
          size="icon-sm"
          variant="ghost"
        >
          <MenuIcon />
        </Button>
        <h1 className="truncate text-sm font-semibold tracking-tight">{pageLabel}</h1>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button size="sm" variant="outline" asChild className="hidden sm:inline-flex">
          <Link href="/framer-agent/chat">
            <SendIcon />
            Ask Framer
          </Link>
        </Button>
        <Button size="icon-sm" variant="outline" asChild className="sm:hidden">
          <Link href="/framer-agent/chat">
            <SendIcon />
            <span className="sr-only">Ask Framer</span>
          </Link>
        </Button>
        <ThemeToggle />
        <NavUser />
      </div>
    </header>
  )
}
