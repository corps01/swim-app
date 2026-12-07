import type { ReactNode } from 'react'
import {
  PARENT_ACCOUNT_PATH,
  PARENT_COURSES_PATH,
  PARENT_CREATE_SWIMMER_PATH,
  PARENT_HOME_PATH,
  PARENT_PAYMENTS_PATH,
  PARENT_SWIMMERS_PATH,
} from '../../lib/appNavigation'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { DesktopSidebar, MobileTabNav, type TabNavItem } from './ResponsiveTabNav'
import { AppNavigationHeader } from './AppNavigationHeader'
import { AppPageHeading } from './AppPageHeading'
import { useBranding } from '../../contexts/BrandingContext'
import { capitalizeLabel } from '../../types/branding'

const PARENT_TABS: TabNavItem[] = [
  { id: 'today', label: 'Today', icon: 'today', href: PARENT_HOME_PATH },
  { id: 'swimmers', label: 'Students', icon: 'groups', href: PARENT_SWIMMERS_PATH },
  { id: 'courses', label: 'Courses', icon: 'menu_book', href: PARENT_COURSES_PATH },
  { id: 'payments', label: 'Payments', icon: 'payments', href: PARENT_PAYMENTS_PATH },
  { id: 'account', label: 'Account', icon: 'account_circle', href: PARENT_ACCOUNT_PATH },
]

interface ParentShellProps {
  children: ReactNode
  activePath: string
  onNavigate: (path: string) => void
  publicPreview?: boolean
  screenTitle?: string
  onBack?: () => void
}

export function ParentShell({
  children,
  activePath,
  onNavigate,
  publicPreview = false,
  screenTitle,
  onBack,
}: ParentShellProps) {
  const { user } = useAuth()
  const { pathname, goBack } = useAppPath()
  const { branding } = useBranding()
  const resolvedTitle = screenTitle ?? (
    pathname === PARENT_HOME_PATH ? 'Today'
      : pathname === PARENT_COURSES_PATH ? 'Your courses'
      : pathname === PARENT_SWIMMERS_PATH ? `Your ${branding.studentTermPlural}`
          : pathname === PARENT_ACCOUNT_PATH ? 'Account'
            : pathname === '/settings' ? 'Settings'
              : pathname === PARENT_CREATE_SWIMMER_PATH ? 'Add student'
                : /\/buds\/?$/.test(pathname) ? 'Daily BUDS check-in'
              : /\/documents\/?$/.test(pathname) ? 'Document history'
                : /\/courses\/[^/]+\/?$/.test(pathname) ? 'Course details'
                  : /\/edit\/?$/.test(pathname) ? 'Edit student'
                    : /\/questionnaire\/?$/.test(pathname) ? 'Questionnaire'
                      : /\/waiver\//.test(pathname) ? 'Sign form'
                        : /^\/swimmers\/[^/]+\/?$/.test(pathname) ? 'Student details'
                          : pathname === '/enroll' ? 'Enroll in a course' : 'Sessions'
  )
  const navProps = {
    items: PARENT_TABS.map((item) => item.id === 'swimmers'
      ? { ...item, label: capitalizeLabel(branding.studentTermPlural) }
      : item),
    activeHref: activePath,
    onNavigate,
    ariaLabel: 'Parent navigation',
  }

  return (
    <div className={`flex min-h-svh flex-col bg-surface pt-[calc(4rem+env(safe-area-inset-top))] text-on-surface ${publicPreview ? '' : 'lg:pl-64'}`}>
      <AppNavigationHeader
        {...navProps}
        profileHref={PARENT_ACCOUNT_PATH}
        profileName={user?.fullName}
        showProfile={!publicPreview}
        showNavigation={!publicPreview}
        branding={branding}
      />

      {!publicPreview ? <DesktopSidebar {...navProps} /> : null}

      <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-40 w-full glass-bar glass-title-bar">
        <div className="mx-auto w-full max-w-md px-2 md:max-w-4xl">
          <AppPageHeading
            title={resolvedTitle}
            onBack={onBack ?? (() => goBack(PARENT_HOME_PATH))}
          />
        </div>
      </div>

      <main className="mx-auto w-full max-w-md flex-1 px-margin-screen pb-[calc(4rem+env(safe-area-inset-bottom))] md:max-w-4xl md:pb-8">
        {children}
      </main>

      {publicPreview ? (
        <nav aria-label="Instructor preview sections" className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-slate-200 bg-white px-3 pb-safe">
          <a href="#profile" className="flex min-h-14 items-center px-3 text-sm font-semibold text-teal-800">Profile</a>
          <a href="#courses" className="flex min-h-14 items-center px-3 text-sm font-semibold text-teal-800">Courses</a>
          <a href="#registration" className="flex min-h-14 items-center px-3 text-sm font-semibold text-teal-800">Get started</a>
        </nav>
      ) : <MobileTabNav {...navProps} />}
    </div>
  )
}
