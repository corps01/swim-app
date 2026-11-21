import { Capacitor } from '@capacitor/core'
import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { COURSE_ACCENT_STYLES } from '../../lib/courseAccent'
import { cn } from '../../lib/cn'
/** Keeps the waves on screen long enough to read as a brand moment, not a flicker. */
const NATIVE_MIN_VISIBLE_MS = 1_400
const FADE_MS = 400

const WAVES_ICON_PATH =
  'M17 16.99c-1.35 0-2.2.42-2.95.8-.65.33-1.18.6-2.05.6-.9 0-1.4-.25-2.05-.6-.75-.38-1.57-.8-2.95-.8s-2.2.42-2.95.8c-.65.33-1.17.6-2.05.6v1.95c1.35 0 2.2-.42 2.95-.8.65-.33 1.17-.6 2.05-.6s1.4.25 2.05.6c.75.38 1.57.8 2.95.8s2.2-.42 2.95-.8c.65-.33 1.18-.6 2.05-.6.9 0 1.4.25 2.05.6.75.38 1.58.8 2.95.8v-1.95c-.9 0-1.4-.25-2.05-.6-.75-.38-1.6-.8-2.95-.8zm0-4.45c-1.35 0-2.2.43-2.95.8-.65.32-1.18.6-2.05.6-.9 0-1.4-.25-2.05-.6-.75-.38-1.57-.8-2.95-.8s-2.2.43-2.95.8c-.65.32-1.17.6-2.05.6v1.95c1.35 0 2.2-.43 2.95-.8.65-.35 1.15-.6 2.05-.6s1.4.25 2.05.6c.75.38 1.57.8 2.95.8s2.2-.43 2.95-.8c.65-.35 1.15-.6 2.05-.6s1.4.25 2.05.6c.75.38 1.58.8 2.95.8v-1.95c-.9 0-1.4-.25-2.05-.6-.75-.38-1.6-.8-2.95-.8zm2.95-8.08c-.75-.38-1.58-.8-2.95-.8s-2.2.42-2.95.8c-.65.32-1.18.6-2.05.6-.9 0-1.4-.25-2.05-.6-.75-.37-1.57-.8-2.95-.8s-2.2.42-2.95.8c-.65.33-1.17.6-2.05.6v1.93c1.35 0 2.2-.43 2.95-.8.65-.33 1.17-.6 2.05-.6s1.4.25 2.05.6c.75.38 1.57.8 2.95.8s2.2-.43 2.95-.8c.65-.32 1.18-.6 2.05-.6.9 0 1.4.25 2.05.6.75.38 1.58.8 2.95.8V5.04c-.9 0-1.4-.25-2.05-.58zM17 8.09c-1.35 0-2.2.43-2.95.8-.65.35-1.15.6-2.05.6s-1.4-.25-2.05-.6c-.75-.38-1.57-.8-2.95-.8s-2.2.43-2.95.8c-.65.35-1.15.6-2.05.6v1.95c1.35 0 2.2-.43 2.95-.8.65-.32 1.18-.6 2.05-.6s1.4.25 2.05.6c.75.38 1.57.8 2.95.8s2.2-.43 2.95-.8c.65-.32 1.18-.6 2.05-.6.9 0 1.4.25 2.05.6.75.38 1.58.8 2.95.8V9.49c-.9 0-1.4-.25-2.05-.6-.75-.38-1.6-.8-2.95-.8z'

/**
 * Full-screen launch splash on native builds. Picks up where the Android
 * launch screen and the static copy in index.html leave off, then fades out
 * once the saved session has been restored.
 */
export function AppSplash() {
  const { loading } = useAuth()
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
        'fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden text-white transition-opacity ease-out',
        leaving && 'pointer-events-none opacity-0',
      )}
      style={{ background: accent.gradient, transitionDuration: `${FADE_MS}ms` }}
      role="status"
      aria-label="Loading SplashPass"
    >
      <SplashWaves colors={accent.waveLayers} />
      <SplashBrand />
    </div>
  )
}

/** The course-card drift waves, anchored as a waterline across the lower screen. */
function SplashWaves({ colors: [back, mid, front] }: { colors: [string, string, string] }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className="splash-waves invite-wave-deep absolute inset-0">
        <div className="invite-wave" style={{ background: back }} />
        <div className="invite-wave invite-wave-two" style={{ background: mid }} />
        <div className="invite-wave invite-wave-three" style={{ background: front }} />
      </div>
    </div>
  )
}

/** Mirrors the static boot splash in index.html so the handoff is seamless. */
function SplashBrand() {
  return (
    <div className="relative z-10 flex flex-col items-center gap-4">
      <div className="flex size-24 items-center justify-center rounded-full bg-white/20">
        <svg viewBox="0 0 24 24" width="56" height="56" fill="currentColor" aria-hidden>
          <path d={WAVES_ICON_PATH} />
        </svg>
      </div>
      <p className="text-3xl font-extrabold tracking-tight">SplashPass</p>
    </div>
  )
}
