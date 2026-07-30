import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type { StudentContext } from '@/lib/framedit-api'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const MS_PER_DAY = 86_400_000

/** Whole days from now until `date` (rounded up). Negative if the date is in the past. */
export function daysUntilDate(date: string | number | Date): number {
  return Math.ceil((new Date(date).getTime() - Date.now()) / MS_PER_DAY)
}

/** The student's first name, falling back through fullName → name → `fallback`. */
export function firstNameOf(
  student: { fullName?: string | null; name?: string | null } | null | undefined,
  fallback = 'Student'
): string {
  const full = student?.fullName ?? student?.name ?? ''
  const first = full.trim().split(/\s+/)[0]
  return first || fallback
}

/** Narrow a loosely-typed JSON column (e.g. Drizzle `jsonb`) to StudentContext. */
export function asStudentContext(value: unknown): StudentContext {
  return value as StudentContext
}

/**
 * "Good morning" / "Good afternoon" / "Good evening" for a 24h hour.
 *
 * Shared by the dashboard greeting and the briefing emails so the two can't
 * drift — the cron previously hardcoded "Good morning" and greeted evening
 * sends incorrectly.
 */
export function greetingForHour(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}
