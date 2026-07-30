"use client";

import { useRouter } from "next/navigation";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useStudentData } from "@/hooks/use-student-data";
import {
  BellIcon,
  SettingsIcon,
  LogOutIcon,
  GraduationCapIcon,
} from "lucide-react";
import { createFrameditClient } from "@/lib/framedit-client";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase();
}

export function NavUser() {
  const { ctx } = useStudentData();
  const router = useRouter();

  const name = ctx?.student?.fullName ?? ctx?.student?.name ?? "Student";
  const email = ctx?.student?.email ?? "";
  const dept = ctx?.student?.department ?? "";

  async function handleSignOut() {
    try {
      const client = createFrameditClient();
      await client.auth.signOut();
    } catch {
      /* ignore */
    }
    router.push("/login");
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            aria-label="Open user menu"
            className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          />
        }
      >
        <Avatar className="size-8 cursor-pointer">
          <AvatarFallback className="text-xs font-semibold bg-muted text-foreground dark:bg-muted dark:text-foreground">
            {initials(name)}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-64">
        <div className="flex items-center gap-3 px-1.5 py-1.5">
          <Avatar className="size-10 shrink-0">
            <AvatarFallback className="text-sm font-semibold bg-muted text-foreground dark:bg-muted dark:text-foreground">
              {initials(name)}
            </AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-col">
            <span className="font-medium text-foreground text-sm truncate">
              {name}
            </span>
            {email && (
              <span className="text-xs text-muted-foreground truncate">
                {email}
              </span>
            )}
            {dept && (
              <span className="text-[10px] text-muted-foreground truncate">
                {dept}
              </span>
            )}
          </div>
        </div>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={() => router.push("/framer-agent/progress")}
          >
            <GraduationCapIcon />
            Syllabus
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => router.push("/framer-agent/notifications")}
          >
            <BellIcon />
            Alerts
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={() => router.push("/framer-agent/settings")}
          >
            <SettingsIcon />
            Preferences
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuItem
            className="w-full cursor-pointer"
            variant="destructive"
            onClick={handleSignOut}
          >
            <LogOutIcon />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
