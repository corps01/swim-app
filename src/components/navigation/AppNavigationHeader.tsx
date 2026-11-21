import { BrandMark } from '../layout/BrandMark'
import { ProfileAvatar } from '../ui'
import { DesktopTabNav, type TabNavItem } from './ResponsiveTabNav'

interface AppNavigationHeaderProps {
  items: TabNavItem[]
  activeHref: string
  onNavigate: (path: string) => void
  ariaLabel: string
  profileHref: string
  profileName?: string | null
  showProfile?: boolean
  showNavigation?: boolean
}

export function AppNavigationHeader({
  items,
  activeHref,
  onNavigate,
  ariaLabel,
  profileHref,
  profileName,
  showProfile = true,
  showNavigation = true,
}: AppNavigationHeaderProps) {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-outline-variant/40 bg-white/90 pt-safe backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full items-center justify-between gap-4 px-4 sm:px-6 lg:px-10 2xl:px-12">
        <div className="flex min-w-0 items-center gap-3 md:gap-5">
          <BrandMark size="sm" className="shrink-0" />
          {showNavigation ? (
            <DesktopTabNav items={items} activeHref={activeHref} onNavigate={onNavigate} ariaLabel={ariaLabel} />
          ) : null}
        </div>
        {showProfile ? (
          <button
            type="button"
            aria-label="Open account"
            onClick={() => onNavigate(profileHref)}
            className="rounded-full outline-none ring-2 ring-transparent transition hover:scale-105 hover:ring-teal-100 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            <ProfileAvatar name={profileName ?? undefined} size="sm" />
          </button>
        ) : null}
      </div>
    </header>
  )
}
