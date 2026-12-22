import { NotificationBell } from '../notifications/Inbox'
import { useState } from 'react'
import { ProfileAvatar } from '../ui'
import { MaterialIcon } from '../ui'
import type { TabNavItem } from './ResponsiveTabNav'
import { AppPageHeading } from './AppPageHeading'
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
  fullWidth = false,
}: AppNavigationHeaderProps) {
  const [profileOpen, setProfileOpen] = useState(false)
  return (
    <header className={`fixed inset-x-0 top-0 z-50 border-b border-outline-variant/40 pt-safe ${fullWidth ? '' : 'md:left-64'}`}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-white/95 backdrop-blur-xl" />
      <div className="relative mx-auto flex h-14 w-full items-center justify-between gap-3 px-3 sm:px-5 lg:px-8">
        <div className="flex min-w-0 items-center">
          {screenTitle && onBack ? <AppPageHeading title={screenTitle} onBack={onBack} /> : null}
        </div>
        {showProfile ? (
          <div className="relative flex shrink-0 items-center">
            <NotificationBell navigate={onNavigate} closeProfile={() => setProfileOpen(false)} />
            <button
              type="button"
              aria-label={profileLabel}
              aria-expanded={profileOpen}
              onClick={() => setProfileOpen((open) => !open)}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-full outline-none ring-2 ring-transparent transition hover:scale-105 hover:ring-sky-50 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              <ProfileAvatar name={profileName ?? undefined} avatarUrl={profileAvatarUrl} size="sm" />
            </button>
            {profileOpen ? (
              <div className="absolute right-0 top-14 z-50 max-h-[calc(100dvh-6rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain w-52 rounded-2xl border border-outline-variant/50 bg-white p-2 shadow-lg" role="menu" aria-label="Profile menu">
                {profileMenuItems.map((item) => (
                  <button key={item.href} type="button" role="menuitem" onClick={() => { setProfileOpen(false); onNavigate(item.href) }} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-on-surface hover:bg-surface-container-low">
                    <MaterialIcon name={item.icon} size={20} className="text-primary" />
                    {item.label}
                  </button>
                ))}
                {!profileMenuItems.length ? <button type="button" role="menuitem" onClick={() => { setProfileOpen(false); onNavigate(profileHref) }} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-on-surface hover:bg-surface-container-low">Open account</button> : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  )
}
