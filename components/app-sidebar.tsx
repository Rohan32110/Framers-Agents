"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { NavGroup } from "@/components/nav-group"
import { navGroups, footerNavLinks } from "@/components/app-shared"
import { AgentActivity } from "@/components/framer-agent/agent-activity"
import { MessageSquareTextIcon, SearchIcon } from "lucide-react"
import { Button } from "@/components/ui/button"

function FramerLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="32" height="32" rx="8" fill="var(--accent-sky)" />
      <path d="M16 4L4 11L16 18L28 11Z" fill="white" />
      <path d="M4 21L16 28L28 21" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 16L16 23L28 16" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function AppSidebar() {
  const pathname = usePathname()

  const isActive = (path?: string) => {
    if (!path) return false
    if (path === "/framer-agent") return pathname === "/framer-agent"
    return pathname.startsWith(path)
  }

  const groupsWithActive = navGroups.map((group) => ({
    ...group,
    items: group.items.map((item) => ({
      ...item,
      isActive: isActive(item.path),
    })),
  }))

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader className="h-14 justify-center">
        <SidebarMenuButton render={<Link href="/framer-agent" />}>
          <FramerLogo />
          <span className="font-semibold">Framer</span>
        </SidebarMenuButton>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarMenuItem className="flex items-center gap-2">
            <SidebarMenuButton
              className="min-w-8 bg-primary text-primary-foreground duration-200 ease-linear hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground"
              tooltip="Ask Framer"
              render={<Link href="/framer-agent/chat" />}
            >
              <MessageSquareTextIcon />
              <span>Ask Framer</span>
            </SidebarMenuButton>
            <Button
              aria-label="Search"
              className="size-8 group-data-[collapsible=icon]:opacity-0"
              size="icon"
              variant="outline"
            >
              <SearchIcon />
              <span className="sr-only">Search</span>
            </Button>
          </SidebarMenuItem>
        </SidebarGroup>

        {groupsWithActive.map((group, index) => (
          <NavGroup key={`sidebar-group-${index}`} {...group} />
        ))}
      </SidebarContent>

      <SidebarFooter>
        {/* Live agent activity feed — shows what the agent is doing right now */}
        <div className="px-1 pb-2 group-data-[collapsible=icon]:hidden">
          <AgentActivity context="home" />
        </div>

        <SidebarMenu>
          {footerNavLinks.map((item) => (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton
                className="text-muted-foreground"
                isActive={isActive(item.path)}
                size="sm"
                render={<a href={item.path} />}
              >
                {item.icon}
                <span>{item.title}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
