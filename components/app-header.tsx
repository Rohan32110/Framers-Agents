"use client"

import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { CustomSidebarTrigger } from "@/components/custom-sidebar-trigger"
import { NavUser } from "@/components/nav-user"
import { BellIcon, SendIcon } from "lucide-react"
import Link from "next/link"

const ROUTE_LABELS: Record<string, string> = {
  "/framer-agent": "Home",
  "/framer-agent/chat": "Ask Framer",
  "/framer-agent/progress": "Syllabus",
  "/framer-agent/knowledge-graph": "Knowledge Map",
  "/framer-agent/calendar": "Integrations",
  "/framer-agent/workflows": "Workflows",
  "/framer-agent/notifications": "Alerts",
  "/framer-agent/settings": "Preferences",
}

export function AppHeader() {
  const pathname = usePathname()
  const pageLabel = ROUTE_LABELS[pathname] ?? "Framer"

  return (
    <header
      className={cn(
        "sticky top-0 z-50 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background/95 backdrop-blur px-4 md:px-6"
      )}
    >
      <div className="flex items-center gap-3">
        <CustomSidebarTrigger />
        <Separator
          className="mr-2 h-4 data-[orientation=vertical]:self-center"
          orientation="vertical"
        />
        <nav className="flex items-center gap-1.5 text-sm">
          <Link
            href="/framer-agent"
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            Framer
          </Link>
          {pathname !== "/framer-agent" && (
            <>
              <span className="text-muted-foreground/50">/</span>
              <span className="font-medium text-foreground">{pageLabel}</span>
            </>
          )}
        </nav>
      </div>

      <div className="flex items-center gap-3">
        <Button size="icon-sm" variant="outline" asChild>
          <Link href="/framer-agent/chat">
            <SendIcon />
            <span className="sr-only">Ask Framer</span>
          </Link>
        </Button>
        <Button aria-label="Alerts" size="icon-sm" variant="outline" asChild>
          <Link href="/framer-agent/notifications">
            <BellIcon />
          </Link>
        </Button>
        <Separator
          className="h-4 data-[orientation=vertical]:self-center"
          orientation="vertical"
        />
        <NavUser />
      </div>
    </header>
  )
}
