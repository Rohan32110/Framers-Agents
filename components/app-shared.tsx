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
  HelpCircleIcon,
  ActivityIcon,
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

export const navGroups: SidebarNavGroup[] = [
  {
    items: [
      {
        title: "Home",
        path: "/framer-agent",
        icon: <LayoutGridIcon />,
      },
      {
        title: "Ask Framer",
        path: "/framer-agent/chat",
        icon: <MessageSquareTextIcon />,
      },
    ],
  },
  {
    label: "Academics",
    items: [
      {
        title: "Syllabus",
        path: "/framer-agent/progress",
        icon: <BarChart2Icon />,
      },
      {
        title: "Knowledge Map",
        path: "/framer-agent/knowledge-graph",
        icon: <NetworkIcon />,
      },
      {
        title: "Integrations",
        path: "/framer-agent/calendar",
        icon: <CalendarIcon />,
      },
    ],
  },
  {
    label: "Automation",
    items: [
      {
        title: "Workflows",
        path: "/framer-agent/workflows",
        icon: <ZapIcon />,
      },
      {
        title: "Alerts",
        path: "/framer-agent/notifications",
        icon: <BellIcon />,
      },
    ],
  },
  {
    label: "Account",
    items: [
      {
        title: "Preferences",
        path: "/framer-agent/settings",
        icon: <SettingsIcon />,
      },
    ],
  },
];

export const footerNavLinks: SidebarNavItem[] = [];

export const navLinks: SidebarNavItem[] = [
  ...navGroups.flatMap((group) =>
    group.items.flatMap((item) =>
      item.subItems?.length ? [item, ...item.subItems] : [item],
    ),
  ),
];
