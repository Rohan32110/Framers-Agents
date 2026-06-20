'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createFrameditClient } from '@/lib/framedit-client'

export default function Home() {
  const router = useRouter()

  useEffect(() => {
    async function checkSession() {
      try {
        const supabase = createFrameditClient()
        const { data: { session } } = await supabase.auth.getSession()
        if (session) {
          router.replace('/framer-agent')
        } else {
          router.replace('/login')
        }
      } catch {
        router.replace('/login')
      }
    }
    checkSession()
  }, [router])

  // Neutral dark screen while checking — no flash of wrong content
  return <div className="min-h-screen bg-[#0A0A0F]" />
}
