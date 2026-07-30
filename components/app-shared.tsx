import type { ReactNode } from "react";
import {
  LayoutGridIcon,
  MessageSquareTextIcon,
  BarChart2Icon,
  NetworkIcon,
  CalendarIcon,
  ZapIcon,
  BellIcon,
  SettingsIcon,
} from "lucide-react";

export type SidebarNavItem = {
  title: string;
  path?: string;
  icon?: ReactNode;
  isActive?: boolean;
  subItems?: SidebarNavItem[];
};

export type SidebarNavGroup = {
  label?: string;
  items: SidebarNavItem[];
};

/**
 * Primary rail destinations. Deliberately short — a rail stops being
 * scannable past ~6 items. Everything else lives under Settings or inside
 * the page it belongs to.
 */
export const railNavItems: SidebarNavItem[] = [
  { title: "Home", path: "/framer-agent", icon: <LayoutGridIcon /> },
  { title: "Ask", path: "/framer-agent/chat", icon: <MessageSquareTextIcon /> },
  { title: "Syllabus", path: "/framer-agent/progress", icon: <BarChart2Icon /> },
  {
    title: "Knowledge",
    path: "/framer-agent/knowledge-graph",
    icon: <NetworkIcon />,
  },
  { title: "Schedule", path: "/framer-agent/calendar", icon: <CalendarIcon /> },
  { title: "Workflows", path: "/framer-agent/workflows", icon: <ZapIcon /> },
  { title: "Alerts", path: "/framer-agent/notifications", icon: <BellIcon /> },
];

/** Pinned to the bottom of the rail, above the brand mark. */
export const railFooterItems: SidebarNavItem[] = [
  { title: "Settings", path: "/framer-agent/settings", icon: <SettingsIcon /> },
];

/** Every primary destination lives on the rail; nothing is hidden away. */
export const secondaryNavItems: SidebarNavItem[] = [];

export const navGroups: SidebarNavGroup[] = [
  { items: railNavItems },
  { label: "Account", items: railFooterItems },
];

export const footerNavLinks: SidebarNavItem[] = [];

export const navLinks: SidebarNavItem[] = [
  ...navGroups.flatMap((group) =>
    group.items.flatMap((item) =>
      item.subItems?.length ? [item, ...item.subItems] : [item],
    ),
  ),
];
