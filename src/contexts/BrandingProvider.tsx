import { scheduleRequest } from '../lib/scheduleRequest'
import { BrandingContext } from './BrandingContext'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { fetchInstructorBranding, fetchParentBranding } from '../lib/api/branding'
import { useAuth } from './AuthContext'
import { defaultBranding, type InstructorBranding } from '../types/branding'



export function BrandingProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth()
  const [branding, setBranding] = useState<InstructorBranding>(defaultBranding())
  const [loading, setLoading] = useState(false)

  const refreshBranding = useCallback(async () => {
    if (!user?.id) {
      setBranding(defaultBranding())
      return
    }
    setLoading(true)
    try {
      const next = user.role === 'instructor'
        ? await fetchInstructorBranding(user.id, user.fullName)
        : await fetchParentBranding(user.id)
      setBranding(next)
    } catch {
      setBranding(defaultBranding('', user.role === 'instructor' ? user.fullName : 'Deep Goal'))
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (!authLoading) return scheduleRequest(refreshBranding)
  }, [authLoading, refreshBranding])

  const value = useMemo(() => ({ branding, loading, refreshBranding }), [branding, loading, refreshBranding])
  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>
}
