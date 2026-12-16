import { Capacitor } from '@capacitor/core'
import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { COURSE_ACCENT_STYLES } from '../../lib/courseAccent'
import { cn } from '../../lib/cn'
import brandLogo from '../../assets/brand-logo.png'
import { useBranding } from '../../contexts/BrandingContext'

const NATIVE_MIN_VISIBLE_MS = 1_400
const FADE_MS = 400

/** Full-screen launch splash on native builds. */
export function AppSplash() {
  const { loading } = useAuth()
  const { branding } = useBranding()
  const [native] = useState(() => Capacitor.isNativePlatform())
  const [minElapsed, setMinElapsed] = useState(false)
  const [gone, setGone] = useState(!native)
  const leaving = !loading && minElapsed

  useEffect(() => {
    if (!native) return
    const timer = window.setTimeout(() => setMinElapsed(true), NATIVE_MIN_VISIBLE_MS)
    return () => window.clearTimeout(timer)
  }, [native])

  useEffect(() => {
    if (!leaving) return
    const timer = window.setTimeout(() => setGone(true), FADE_MS)
    return () => window.clearTimeout(timer)
  }, [leaving])

  if (gone) return null

  const accent = COURSE_ACCENT_STYLES.primary
  return (
    <div
      className={cn(
        'fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden text-white transition-opacity ease-out motion-reduce:transition-none',
        leaving && 'pointer-events-none opacity-0',
      )}
      style={{ background: accent.gradient, transitionDuration: `${FADE_MS}ms` }}
      role="status"
      aria-label={`Loading ${branding.businessName}`}
    >
      <SplashBrand businessName={branding.businessName} logoUrl={branding.logoUrl} />
    </div>
  )
}

function SplashBrand({ businessName, logoUrl }: { businessName: string; logoUrl: string | null }) {
  return (
    <div className="relative z-10 flex flex-col items-center gap-4">
      <div className="flex size-24 items-center justify-center rounded-full bg-white/20">
        <img src={logoUrl || brandLogo} alt="" className="logo-loader-mark rounded-full p-2" />
      </div>
      <p className="text-3xl font-extrabold tracking-tight">{businessName}</p>
    </div>
  )
}
