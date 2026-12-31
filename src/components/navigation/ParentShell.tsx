import { useStudentWords } from '../../contexts/useStudentWords'
import { usePageMotion } from '../../lib/motion'
import { useEffect, useState, type ReactNode } from 'react'
import {
  PARENT_ACCOUNT_PATH,
  PARENT_COURSES_PATH,
  PARENT_CREATE_SWIMMER_PATH,
  PARENT_HOME_PATH,
  PARENT_PAYMENTS_PATH,
  PARENT_SWIMMERS_PATH,
  SETTINGS_PATH,
  matchPublicSessionPath,
} from '../../lib/appNavigation'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { appBreadcrumbParents } from '../../lib/appBreadcrumbs'
import { DesktopSidebar, MobileTabNav, type TabNavItem } from './ResponsiveTabNav'
import { AppNavigationHeader } from './AppNavigationHeader'
import { useBranding } from '../../contexts/BrandingContext'
import { capitalizeLabel } from '../../types/branding'
import { fetchProfile, getProfilePhotoUrl } from '../../lib/api/profile'
import { OfflineNotice } from '../ui/OfflineNotice'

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
  contentHasPadding?: boolean
  wideContent?: boolean
  screenTitle?: string
  onBack?: () => void
  confirmNavigation?: (proceed: () => void) => void
}

export function ParentShell({
  children,
  activePath,
  onNavigate,
  publicPreview = false,
  contentHasPadding = false,
  wideContent = false,
  screenTitle,
  onBack,
  confirmNavigation,
}: ParentShellProps) {
  const words = useStudentWords()
  const { user } = useAuth()
  const { pathname, search, goBack } = useAppPath()
  const { branding } = useBranding()
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  useEffect(() => { if (user?.id) void fetchProfile(user.id).then(profile => getProfilePhotoUrl(profile?.avatar_path ?? null)).then(setAvatarUrl).catch(() => setAvatarUrl(null)) }, [user?.id])
  const resolvedTitle = screenTitle ?? (
    pathname === PARENT_HOME_PATH ? 'Today'
      : pathname === PARENT_COURSES_PATH ? 'Your courses'
      : pathname === PARENT_SWIMMERS_PATH ? `Your ${branding.studentTermPlural}`
          : pathname === PARENT_ACCOUNT_PATH ? 'Account'
            : pathname === '/settings' ? 'Settings'
              : pathname === PARENT_CREATE_SWIMMER_PATH ? `Add ${words.one}`
                : /\/buds\/?$/.test(pathname) ? 'Daily check-in'
              : /\/documents\/?$/.test(pathname) ? 'Document history'
                : /\/courses\/[^/]+\/?$/.test(pathname) ? 'Course details'
                  : /\/edit\/?$/.test(pathname) ? `Edit ${words.one}`
                    : /\/questionnaire\/?$/.test(pathname) ? 'Questionnaire'
                      : /\/waiver\//.test(pathname) ? 'Sign form'
                        : /^\/swimmers\/[^/]+\/?$/.test(pathname) ? `${words.One} details`
                          : pathname === '/enroll' ? 'Enroll in a course' : 'Sessions'
  )
  const pageMotion = usePageMotion()
  const navProps = {
    items: PARENT_TABS.map((item) => item.id === 'swimmers'
      ? { ...item, label: capitalizeLabel(branding.studentTermPlural) }
      : item),
    activeHref: pathname === SETTINGS_PATH ? SETTINGS_PATH : activePath,
    // Tabs, sidebar, breadcrumbs and the account menu all ask before unsaved work is lost.
    onNavigate: confirmNavigation ? (path: string) => confirmNavigation(() => onNavigate(path)) : onNavigate,
    ariaLabel: 'Parent navigation',
  }

  return (
    <div className={`flex min-h-svh w-full max-w-full flex-col overflow-x-clip pt-[calc(3.5rem+env(safe-area-inset-top))] text-on-surface bg-surface ${publicPreview ? '' : 'md:pl-64'}`}>
      <AppNavigationHeader
        {...navProps}
        profileHref={PARENT_ACCOUNT_PATH}
        profileName={user?.fullName}
        profileAvatarUrl={avatarUrl}
        profileMenuItems={[{ label: 'Account', href: PARENT_ACCOUNT_PATH, icon: 'account_circle' }, { label: 'Settings', href: SETTINGS_PATH, icon: 'settings' }]}
        screenTitle={resolvedTitle}
        breadcrumbParents={publicPreview ? undefined : appBreadcrumbParents({
          pathname, search, instructor: false, studentLabel: words.One,
          activeSection: navProps.items.find(item => item.href === activePath),
        })}
        onBack={PARENT_TABS.some(tab => tab.href === pathname) && !onBack ? undefined : onBack ?? (() => goBack(PARENT_HOME_PATH))}
        showProfile={!publicPreview}
        fullWidth={publicPreview}
        showNavigation={!publicPreview}
        branding={branding}
      />

      {!publicPreview ? <DesktopSidebar {...navProps} accountRole="parent" accountName={user?.fullName} settingsHref={SETTINGS_PATH} branding={branding} /> : null}

      <OfflineNotice>Bookings, payments and gate codes need a connection.</OfflineNotice>

      <main className={`${pageMotion} mx-auto w-full flex-1 ${contentHasPadding ? '' : 'px-margin-screen'} pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-8 ${wideContent ? 'md:max-w-[1600px] md:px-gutter-desktop' : 'max-w-md md:max-w-4xl'}`}>
        {children}
      </main>

      {publicPreview ? matchPublicSessionPath(pathname) ? null : (
        <nav aria-label="Instructor preview sections" className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-slate-200 bg-white px-3 pb-safe">
          <a href="#profile" className="flex min-h-14 items-center px-3 text-sm font-semibold text-sky-800">Profile</a>
          <a href="#courses" className="flex min-h-14 items-center px-3 text-sm font-semibold text-sky-800">Courses</a>
          <a href="#registration" className="flex min-h-14 items-center px-3 text-sm font-semibold text-sky-800">Get started</a>
        </nav>
      ) : <MobileTabNav {...navProps} activeHref={pathname === SETTINGS_PATH ? PARENT_ACCOUNT_PATH : activePath} />}
    </div>
  )
}
