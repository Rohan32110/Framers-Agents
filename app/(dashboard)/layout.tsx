import { StudySettingsProvider } from '@/components/framer-agent/study-settings-provider'

/**
 * Dashboard shell. Owns the single copy of study settings so a change made on
 * the Settings page is immediately visible to the study plan, calendar and
 * workflow pages.
 */
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <StudySettingsProvider>{children}</StudySettingsProvider>
}
