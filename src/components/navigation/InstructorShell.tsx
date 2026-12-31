import { useStudentWords } from '../../contexts/useStudentWords'
import { usePageMotion } from '../../lib/motion'
import { APP_NAME } from '../../lib/brand'
import { useEffect, useState, type ReactNode } from 'react'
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
  SETTINGS_PATH,
  type InstructorTab,
  instructorPathForTab,
} from '../../lib/appNavigation'
import { AppNavigationHeader } from './AppNavigationHeader'
import { DesktopSidebar, MobileTabNav, type TabNavItem } from './ResponsiveTabNav'
import { useAppPath } from '../../hooks/useAppPath'
import { appBreadcrumbParents } from '../../lib/appBreadcrumbs'
import { useBranding } from '../../contexts/BrandingContext'
import { capitalizeLabel } from '../../types/branding'
import { useAuth } from '../../hooks/useAuth'
import { getProfilePhotoUrl } from '../../lib/api/profile'
import { OfflineNotice } from '../ui/OfflineNotice'

const INSTRUCTOR_TABS: TabNavItem[] = [
  { id: 'agenda', label: 'Calendar', icon: 'today', href: INSTRUCTOR_HOME_PATH },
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
  confirmNavigation?: (proceed: () => void) => void
}

export function InstructorShell({
  children,
  activeTab,
  onNavigate,
  instructorName,
  wideContent = false,
  screenTitle,
  onBack,
  confirmNavigation,
}: InstructorShellProps) {
  const words = useStudentWords()
  const { pathname, search, goBack } = useAppPath({ includeCalendarSearch: false })
  const { branding } = useBranding()
  const { user } = useAuth()
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  useEffect(() => { if (user?.id) void import('../../lib/api/profile').then(({ fetchProfile }) => fetchProfile(user.id).then(profile => getProfilePhotoUrl(profile?.avatar_path ?? null)).then(setAvatarUrl).catch(() => setAvatarUrl(null))) }, [user?.id])
  const activePath = activePathForTab(activeTab)
  const pageMotion = usePageMotion(pathname.startsWith('/instructor/progress/log'))
  const navProps = {
    items: INSTRUCTOR_TABS.map((item) => item.id === 'swimmers'
      ? { ...item, label: capitalizeLabel(branding.studentTermPlural) }
      : item),
    activeHref: pathname === SETTINGS_PATH ? SETTINGS_PATH : activePath,
    // Tabs, sidebar, breadcrumbs and the account menu all ask before unsaved work is lost.
    onNavigate: confirmNavigation ? (path: string) => confirmNavigation(() => onNavigate(path)) : onNavigate,
    ariaLabel: 'Instructor navigation',
  }

  const resolvedTitle = screenTitle ?? (
    pathname === INSTRUCTOR_HOME_PATH ? 'Calendar'
      : pathname === INSTRUCTOR_COURSES_PATH ? 'Courses'
        : pathname === INSTRUCTOR_SWIMMERS_PATH ? capitalizeLabel(branding.studentTermPlural)
          : pathname === INSTRUCTOR_ACCOUNT_PATH ? 'Account'
              : pathname === '/settings' ? 'Settings'
                : pathname === INSTRUCTOR_CREATE_COURSE_PATH ? 'Create course'
                  : /^\/instructor\/courses\/[^/]+\/edit\/?$/.test(pathname) ? 'Edit course'
                    : pathname === '/instructor/account/public-page' ? 'Public instructor page'
              : pathname === INSTRUCTOR_PROGRESS_LOG_PATH ? `Log ${words.one} progress`
                : pathname === INSTRUCTOR_FORMS_PATH || pathname === `${INSTRUCTOR_FORMS_PATH}/new` ? 'Create form'
                  : /\/submissions\/[^/]+\/?$/.test(pathname) ? 'Form details'
                    : /\/edit\/?$/.test(pathname) ? 'Edit form'
                      : matchInstructorDeckPath(pathname) ? 'Session roster'
                        : /\/slots\/[^/]+\/?$/.test(pathname) ? 'Session time'
                          : matchInstructorSwimmerPath(pathname) ? `${words.One} details`
                            : /\/courses\/[^/]+\/?$/.test(pathname)
                              ? new URLSearchParams(search).get('tab') === 'forms' ? 'Course forms'
                                : new URLSearchParams(search).get('tab') === 'schedule' ? 'Course schedule' : 'Course details'
                              : 'Account'
  )

  return (
    <div className="flex min-h-svh w-full max-w-full flex-col overflow-x-clip bg-surface pt-[calc(3.5rem+env(safe-area-inset-top))] text-on-surface md:pl-64">
      <AppNavigationHeader
        {...navProps}
        profileHref={INSTRUCTOR_ACCOUNT_PATH}
        profileLabel="Account menu"
        profileName={instructorName}
        profileAvatarUrl={avatarUrl}
        profileMenuItems={[{ label: 'Account', href: INSTRUCTOR_ACCOUNT_PATH, icon: 'account_circle' }, { label: 'Settings', href: SETTINGS_PATH, icon: 'settings' }]}
        screenTitle={resolvedTitle}
        breadcrumbParents={appBreadcrumbParents({
          pathname, search, instructor: true, studentLabel: words.One,
          activeSection: navProps.items.find(item => item.href === activePath),
        })}
        onBack={INSTRUCTOR_TABS.some(tab => tab.href === pathname) ? undefined : onBack ?? (() => goBack(INSTRUCTOR_HOME_PATH))}
        branding={branding}
      />

      <DesktopSidebar {...navProps} settingsHref={SETTINGS_PATH} brandName={branding.businessName || APP_NAME} accountRole="instructor" accountName={instructorName} branding={branding} />

      <OfflineNotice>Progress notes are saved on this device and sent when you reconnect. Everything else needs a connection.</OfflineNotice>

      <main
        className={`${pageMotion} mx-auto flex w-full max-w-2xl flex-1 flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-8 ${wideContent ? 'md:max-w-[1600px]' : 'md:max-w-4xl'}`}
      >
        {children}
      </main>

      <MobileTabNav {...navProps} activeHref={pathname === SETTINGS_PATH ? INSTRUCTOR_ACCOUNT_PATH : activePath} />
    </div>
  )
}
