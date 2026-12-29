import { NotificationBell } from '../notifications/Inbox'
import { useEffect, useRef, useState } from 'react'
import { ProfileAvatar } from '../ui'
import { MaterialIcon } from '../ui'
import { ActionButton } from '../ui/ActionButton'
import type { TabNavItem } from './ResponsiveTabNav'
import { AppPageHeading } from './AppPageHeading'
import { AppBreadcrumbs } from './AppBreadcrumbs'
import type { BreadcrumbLink } from '../../lib/appBreadcrumbs'
import { useMobileBackSwipe } from '../../hooks/useMobileBackSwipe'
import type { InstructorBranding } from '../../types/branding'

interface AppNavigationHeaderProps {
  items: TabNavItem[]
  activeHref: string
  onNavigate: (path: string) => void
  ariaLabel: string
  profileHref: string
  profileLabel?: string
  profileName?: string | null
  profileAvatarUrl?: string | null
  showProfile?: boolean
  showNavigation?: boolean
  branding: InstructorBranding
  profileMenuItems?: Array<{ label: string; href: string; icon: string }>
  screenTitle?: string
  onBack?: () => void
  breadcrumbParents?: BreadcrumbLink[]
  confirmNavigation?: (proceed: () => void) => void
  fullWidth?: boolean
}

export function AppNavigationHeader({
  onNavigate,
  profileHref,
  profileLabel = 'Account menu',
  profileName,
  profileAvatarUrl,
  showProfile = true,
  profileMenuItems = [],
  screenTitle,
  onBack,
  breadcrumbParents,
  confirmNavigation,
  fullWidth = false,
}: AppNavigationHeaderProps) {
  const [profileOpen, setProfileOpen] = useState(false)
  const profile = useRef<HTMLDivElement>(null)
  const profileTrigger = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!profileOpen) return
    const dismissOutside = (event: Event) => {
      if (event.target instanceof Node && !profile.current?.contains(event.target)) setProfileOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setProfileOpen(false)
      profileTrigger.current?.focus()
    }
    document.addEventListener('pointerdown', dismissOutside)
    document.addEventListener('focusin', dismissOutside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside)
      document.removeEventListener('focusin', dismissOutside)
      document.removeEventListener('keydown', escape)
    }
  }, [profileOpen])
  useMobileBackSwipe(breadcrumbParents ? onBack : undefined)
  return (
    <header className={`fixed inset-x-0 top-0 z-50 border-b border-outline-variant/40 pt-safe ${fullWidth ? '' : 'md:left-64'}`}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-white/95 backdrop-blur-xl" />
      <div className="relative mx-auto flex h-14 w-full items-center justify-between gap-3 px-3 sm:px-5 lg:px-8">
        {screenTitle ? <>
          <div className={breadcrumbParents ? 'md:hidden' : undefined}>
            <AppPageHeading title={screenTitle} onBack={onBack} />
          </div>
          {breadcrumbParents ? (
            <div className="hidden min-w-0 flex-1 md:block">
              <AppBreadcrumbs parents={breadcrumbParents} title={screenTitle} onNavigate={path => {
                if (confirmNavigation) confirmNavigation(() => onNavigate(path))
                else onNavigate(path)
              }} />
            </div>
          ) : null}
        </> : <div />}
        {showProfile ? (
          <div className="relative flex shrink-0 items-center">
            <NotificationBell navigate={onNavigate} closeProfile={() => setProfileOpen(false)} />
            <div ref={profile}>
            <button
              ref={profileTrigger}
              type="button"
              aria-label={profileLabel}
              aria-expanded={profileOpen}
              onClick={() => setProfileOpen((open) => !open)}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-full outline-none ring-2 ring-transparent transition hover:scale-105 hover:ring-sky-50 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <ProfileAvatar name={profileName ?? undefined} avatarUrl={profileAvatarUrl} size="sm" />
            </button>
            {profileOpen ? (
              <div className="absolute right-0 top-14 z-50 max-h-[calc(100dvh-6rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain w-52 rounded-2xl border border-outline-variant/50 bg-white p-2 shadow-lg" role="group" aria-label="Profile actions">
                {profileMenuItems.map((item) => (
                  <ActionButton key={item.href} variant="ghost" size="sm" onClick={() => { setProfileOpen(false); onNavigate(item.href) }} className="w-full [&>span]:justify-start">
                    <MaterialIcon name={item.icon} size={20} className="text-primary" />
                    {item.label}
                  </ActionButton>
                ))}
                {!profileMenuItems.length ? <ActionButton variant="ghost" size="sm" onClick={() => { setProfileOpen(false); onNavigate(profileHref) }} className="w-full [&>span]:justify-start">Open account</ActionButton> : null}
              </div>
            ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </header>
  )
}
