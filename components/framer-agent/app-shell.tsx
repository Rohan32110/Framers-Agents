"use client"

import { useState } from "react"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import { AppHeader } from "@/components/app-header"
import { AppRail, MobileNav } from "@/components/app-rail"

export function AppShell({ children }: { children: React.ReactNode }) {
  const [navOpen, setNavOpen] = useState(false)

  return (
    <TooltipProvider>
      <div className="flex h-svh overflow-hidden">
        {/* Persistent rail — desktop only */}
        <div className="hidden md:flex">
          <AppRail />
        </div>

        {/* Off-canvas nav — small screens */}
        <Sheet open={navOpen} onOpenChange={setNavOpen}>
          <SheetContent side="left" className="w-64 p-0">
            <SheetHeader className="sr-only">
              <SheetTitle>Navigation</SheetTitle>
              <SheetDescription>Main site navigation</SheetDescription>
            </SheetHeader>
            <MobileNav onNavigate={() => setNavOpen(false)} />
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader onOpenNav={() => setNavOpen(true)} />
          <main className="flex flex-1 flex-col overflow-y-auto">{children}</main>
        </div>
      </div>
    </TooltipProvider>
  )
}
