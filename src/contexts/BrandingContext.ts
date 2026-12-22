import { createContext, useContext } from 'react'
import type { InstructorBranding } from '../types/branding'

interface BrandingContextValue {
  branding: InstructorBranding
  loading: boolean
  refreshBranding: () => Promise<void>
}

export const BrandingContext = createContext<BrandingContextValue | null>(null)

export function useBranding(): BrandingContextValue {
  const context = useContext(BrandingContext)
  if (!context) throw new Error('useBranding must be used within BrandingProvider')
  return context
}
