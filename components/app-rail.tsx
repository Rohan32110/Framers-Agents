"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { BrandLogo } from "@/components/brand-logo"
import {
  railNavItems,
  railFooterItems,
  secondaryNavItems,
  type SidebarNavItem,
} from "@/components/app-shared"

function isActivePath(pathname: string, path?: string) {
  if (!path) return false
  if (path === "/framer-agent") return pathname === "/framer-agent"
  return pathname.startsWith(path)
}

/** A rail slot: icon stacked above its label, active state as a filled tile. */
function RailLink({
  item,
  active,
  onNavigate,
}: {
  item: SidebarNavItem
  active: boolean
  onNavigate?: () => void
}) {
  return (
    <Link
      href={item.path ?? "#"}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className="group flex flex-col items-center gap-1.5 py-1.5"
    >
      <span
        className={cn(
          "flex size-9 items-center justify-center rounded-lg transition-colors duration-200",
          "[&_svg]:size-4.5",
          active
            ? "bg-secondary text-foreground"
            : "text-muted-foreground group-hover:bg-secondary/60 group-hover:text-foreground",
        )}
      >
        {item.icon}
      </span>
      <span
        className={cn(
          "text-[9px] leading-none tracking-tight transition-colors duration-200",
          active
            ? "font-semibold text-foreground"
            : "font-medium text-muted-foreground group-hover:text-foreground",
        )}
      >
        {item.title}
      </span>
    </Link>
  )
}

/**
 * Persistent icon rail. Narrow, label-under-icon, brand mark pinned to the
 * bottom. Hidden below `md` — small screens get the same nav in a drawer.
 */
export function AppRail({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Main"
      className="flex h-full w-16 shrink-0 flex-col border-r bg-sidebar"
    >
      {/* Brand */}
      <div className="flex h-14 shrink-0 items-center justify-center border-b">
        <Link
          href="/framer-agent"
          onClick={onNavigate}
          aria-label="Framer Agent home"
          className="flex items-center justify-center"
        >
          <BrandLogo size={24} priority />
        </Link>
      </div>

      {/* Primary destinations */}
      <div className="no-scrollbar flex flex-1 flex-col gap-0.5 overflow-y-auto px-1 py-2">
        {railNavItems.map((item) => (
          <RailLink
            key={item.title}
            item={item}
            active={isActivePath(pathname, item.path)}
            onNavigate={onNavigate}
          />
        ))}
      </div>

      {/* Account + brand mark, pinned to the bottom */}
      <div className="flex shrink-0 flex-col gap-0.5 border-t px-1 pt-1.5 pb-2">
        {railFooterItems.map((item) => (
          <RailLink
            key={item.title}
            item={item}
            active={isActivePath(pathname, item.path)}
            onNavigate={onNavigate}
          />
        ))}
        {/* Wordmark only — the logo already sits at the top of the rail. */}
        <p className="pt-2 text-center text-[8px] font-medium leading-tight text-muted-foreground">
          Let&apos;s Get
          <br />
          Organized
        </p>
      </div>
    </nav>
  )
}

/**
 * Drawer contents for small screens: the rail items plus the secondary
 * destinations that do not earn a permanent rail slot.
 */
export function MobileNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()

  const groups: { label?: string; items: SidebarNavItem[] }[] = [
    { items: railNavItems },
    { label: "More", items: secondaryNavItems },
    { label: "Account", items: railFooterItems },
  ]

  return (
    <nav aria-label="Main" className="flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b px-4">
        <BrandLogo size={22} />
        <span className="text-sm font-semibold tracking-tight">Framer</span>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-3">
        {groups.map((group, i) => (
          <div key={group.label ?? `group-${i}`} className="mb-4 last:mb-0">
            {group.label && (
              <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                {group.label}
              </p>
            )}
            <div className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const active = isActivePath(pathname, item.path)
                return (
                  <Link
                    key={item.title}
                    href={item.path ?? "#"}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors duration-200",
                      "[&_svg]:size-4 [&_svg]:shrink-0",
                      active
                        ? "bg-secondary font-medium text-foreground"
                        : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                    )}
                  >
                    {item.icon}
                    {item.title}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </nav>
  )
}
