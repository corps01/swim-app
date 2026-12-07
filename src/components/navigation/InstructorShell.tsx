import type { ReactNode } from 'react'
import {
  INSTRUCTOR_ACCOUNT_PATH,
  INSTRUCTOR_COURSES_PATH,
  INSTRUCTOR_CREATE_COURSE_PATH,
  INSTRUCTOR_FORMS_PATH,
  INSTRUCTOR_HOME_PATH,
  INSTRUCTOR_PROGRESS_LOG_PATH,
  matchInstructorSwimmerPath,
  matchInstructorDeckPath,
  INSTRUCTOR_SWIMMERS_PATH,
  INSTRUCTOR_PAYMENTS_PATH,
  type InstructorTab,
  instructorPathForTab,
} from '../../lib/appNavigation'
import { AppNavigationHeader } from './AppNavigationHeader'
import { DesktopSidebar, MobileTabNav, type TabNavItem } from './ResponsiveTabNav'
import { AppPageHeading } from './AppPageHeading'
import { useAppPath } from '../../hooks/useAppPath'
import { useBranding } from '../../contexts/BrandingContext'
import { capitalizeLabel } from '../../types/branding'

const INSTRUCTOR_TABS: TabNavItem[] = [
  { id: 'agenda', label: 'Today', icon: 'today', href: INSTRUCTOR_HOME_PATH },
  { id: 'courses', label: 'Courses', icon: 'menu_book', href: INSTRUCTOR_COURSES_PATH },
  { id: 'swimmers', label: 'Students', icon: 'groups', href: INSTRUCTOR_SWIMMERS_PATH },
  { id: 'payments', label: 'Payments', icon: 'payments', href: INSTRUCTOR_PAYMENTS_PATH },
  { id: 'account', label: 'Account', icon: 'account_circle', href: INSTRUCTOR_ACCOUNT_PATH },
]

function activePathForTab(tab: InstructorTab): string {
  return instructorPathForTab(tab)
}

interface InstructorShellProps {
  children: ReactNode
  activeTab: InstructorTab
  onNavigate: (path: string) => void
  instructorName: string
  /** Wider main column for two-column card grids (e.g. Courses). */
  wideContent?: boolean
  screenTitle?: string
  onBack?: () => void
}

export function InstructorShell({
  children,
  activeTab,
  onNavigate,
  instructorName,
  wideContent = false,
  screenTitle,
  onBack,
}: InstructorShellProps) {
  const { pathname, search, goBack } = useAppPath()
  const { branding } = useBranding()
  const activePath = activePathForTab(activeTab)
  const navProps = {
    items: INSTRUCTOR_TABS.map((item) => item.id === 'swimmers'
      ? { ...item, label: capitalizeLabel(branding.studentTermPlural) }
      : item),
    activeHref: activePath,
    onNavigate,
    ariaLabel: 'Instructor navigation',
  }

  const resolvedTitle = screenTitle ?? (
    pathname === INSTRUCTOR_HOME_PATH ? 'Today'
      : pathname === INSTRUCTOR_COURSES_PATH ? 'Courses & invites'
        : pathname === INSTRUCTOR_SWIMMERS_PATH ? capitalizeLabel(branding.studentTermPlural)
          : pathname === INSTRUCTOR_ACCOUNT_PATH ? 'Account'
              : pathname === '/settings' ? 'Settings'
                : pathname === INSTRUCTOR_CREATE_COURSE_PATH ? 'Create course'
                  : /^\/instructor\/courses\/[^/]+\/edit\/?$/.test(pathname) ? 'Edit course'
                    : pathname === '/instructor/account/public-page' ? 'Public instructor page'
              : pathname === INSTRUCTOR_PROGRESS_LOG_PATH ? 'Log student progress'
                : pathname === INSTRUCTOR_FORMS_PATH || pathname === `${INSTRUCTOR_FORMS_PATH}/new` ? 'Create questionnaire'
                  : /\/submissions\/[^/]+\/?$/.test(pathname) ? 'Form details'
                    : /\/edit\/?$/.test(pathname) ? 'Edit questionnaire'
                      : Boolean(matchInstructorDeckPath(pathname)) ? 'Session roster'
                        : /\/slots\/[^/]+\/?$/.test(pathname) ? 'Session time'
                          : Boolean(matchInstructorSwimmerPath(pathname)) ? 'Student details'
                            : /\/courses\/[^/]+\/?$/.test(pathname)
                              ? new URLSearchParams(search).get('tab') === 'forms' ? 'Course forms'
                                : new URLSearchParams(search).get('tab') === 'schedule' ? 'Course schedule' : 'Course details'
                              : 'Account'
  )

  return (
    <div className="flex min-h-svh flex-col bg-surface pt-[calc(4rem+env(safe-area-inset-top))] text-on-surface lg:pl-64">
      <AppNavigationHeader
        {...navProps}
        profileHref={INSTRUCTOR_ACCOUNT_PATH}
        profileName={instructorName}
        branding={branding}
      />

      <DesktopSidebar {...navProps} />

      <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-40 w-full glass-bar glass-title-bar">
        <div className={`mx-auto w-full max-w-md px-2 ${wideContent ? 'md:max-w-6xl' : 'md:max-w-4xl'}`}>
          <AppPageHeading
            title={resolvedTitle}
            onBack={onBack ?? (() => goBack(INSTRUCTOR_HOME_PATH))}
          />
        </div>
      </div>

      <main
        className={`mx-auto flex w-full max-w-md flex-1 flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-8 ${wideContent ? 'md:max-w-6xl' : 'md:max-w-4xl'}`}
      >
        {children}
      </main>

      <MobileTabNav {...navProps} />
    </div>
  )
}
