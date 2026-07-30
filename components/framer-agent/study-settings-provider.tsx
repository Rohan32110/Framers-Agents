'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { useStudentData } from '@/hooks/use-student-data'

export interface ExamOverride {
  courseCode: string
  date: string
}

export interface StudySettings {
  studyHoursPerDay: number
  preferredStartTime: string
  morningBriefingTime: string
  morningEmailEnabled: boolean
  morningEmailAddress: string
  examDateOverrides: ExamOverride[]
  calendarAutoPushEnabled: boolean
  preferredModel?: string | null
}

/**
 * Values used only until the real settings arrive. Consumers should gate on
 * `loading` rather than rendering these — showing a plausible-but-wrong "1h/day"
 * that later flips is worse than showing a skeleton.
 */
const FALLBACK: StudySettings = {
  studyHoursPerDay: 1.5,
  preferredStartTime: '09:00',
  morningBriefingTime: '09:00',
  morningEmailEnabled: false,
  morningEmailAddress: '',
  examDateOverrides: [],
  calendarAutoPushEnabled: false,
  preferredModel: null,
}

function normalise(data: Record<string, unknown>): StudySettings {
  return {
    studyHoursPerDay: (data.studyHoursPerDay as number) ?? FALLBACK.studyHoursPerDay,
    preferredStartTime: (data.preferredStartTime as string) ?? FALLBACK.preferredStartTime,
    morningBriefingTime: (data.morningBriefingTime as string) ?? FALLBACK.morningBriefingTime,
    morningEmailEnabled: (data.morningEmailEnabled as boolean) ?? false,
    morningEmailAddress: (data.morningEmailAddress as string) ?? '',
    examDateOverrides: (data.examDateOverrides as ExamOverride[]) ?? [],
    calendarAutoPushEnabled: (data.calendarAutoPushEnabled as boolean) ?? false,
    preferredModel: (data.preferredModel as string | null) ?? null,
  }
}

interface StudySettingsContextValue {
  settings: StudySettings
  /** True until the first fetch resolves. Gate any settings-derived UI on this. */
  loading: boolean
  googleConnected: boolean
  /**
   * Update local state without persisting — for controlled inputs. Accepts a
   * patch object or an updater, mirroring `useState`'s setter.
   */
  setLocal: (
    patch: Partial<StudySettings> | ((prev: StudySettings) => StudySettings),
  ) => void
  /** Persist to the server. Resolves false when the save failed. */
  save: (next?: Partial<StudySettings>) => Promise<boolean>
  refresh: () => Promise<void>
}

const StudySettingsContext = createContext<StudySettingsContextValue | null>(null)

/**
 * Single owner of the student's study settings.
 *
 * Previously Home, Settings, Calendar and Workflows each fetched
 * `/api/study-settings` into their own state with an `[accessToken]` dependency
 * that never changed — so saving in Settings left every other page stale, and
 * the study plan kept using the old hours/start time. One shared copy means a
 * save is visible everywhere on the next render, with no refetch or reload.
 */
export function StudySettingsProvider({ children }: { children: React.ReactNode }) {
  const { accessToken } = useStudentData()
  const [settings, setSettings] = useState<StudySettings>(FALLBACK)
  const [googleConnected, setGoogleConnected] = useState(false)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    if (!accessToken) return
    try {
      const res = await fetch('/api/study-settings', {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (res.ok) {
        const data = await res.json()
        setSettings(normalise(data))
        setGoogleConnected(!!data.googleConnected)
      }
    } catch {
      /* keep whatever we have — the fallback is still usable */
    } finally {
      setLoading(false)
    }
  }, [accessToken])

  useEffect(() => {
    if (!accessToken) return
    void refresh()
  }, [accessToken, refresh])

  const setLocal = useCallback(
    (patch: Partial<StudySettings> | ((prev: StudySettings) => StudySettings)) => {
      setSettings((prev) =>
        typeof patch === 'function' ? patch(prev) : { ...prev, ...patch },
      )
    },
    [],
  )

  const save = useCallback(
    async (next?: Partial<StudySettings>) => {
      if (!accessToken) return false
      const merged = next ? { ...settings, ...next } : settings
      try {
        const res = await fetch('/api/study-settings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify(merged),
        })
        if (!res.ok) return false
        // Commit locally so every consumer re-renders immediately — this is what
        // makes the study plan pick up new hours without a reload.
        setSettings(merged)
        return true
      } catch {
        return false
      }
    },
    [accessToken, settings],
  )

  const value = useMemo(
    () => ({ settings, loading, googleConnected, setLocal, save, refresh }),
    [settings, loading, googleConnected, setLocal, save, refresh],
  )

  return (
    <StudySettingsContext.Provider value={value}>
      {children}
    </StudySettingsContext.Provider>
  )
}

export function useStudySettings(): StudySettingsContextValue {
  const ctx = useContext(StudySettingsContext)
  if (!ctx) {
    throw new Error('useStudySettings must be used within a StudySettingsProvider')
  }
  return ctx
}
