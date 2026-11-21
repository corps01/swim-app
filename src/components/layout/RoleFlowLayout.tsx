import type { ReactNode } from 'react'
import type { AppLayoutProps } from './AppLayout'
import { InstructorShell } from '../navigation/InstructorShell'
import { ParentShell } from '../navigation/ParentShell'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { PARENT_ACCOUNT_PATH, PARENT_COURSES_PATH, PARENT_HOME_PATH, PARENT_SWIMMERS_PATH, PASSWORD_PATH, PASSWORD_RECOVERY_PATH, parseParentRoute, type InstructorTab } from '../../lib/appNavigation'

/** Shared chrome for routed forms, including loading and error states. */
export function RoleFlowLayout({ children, title, subtitle, onBack, wide, action }: AppLayoutProps & { action?: ReactNode }) {
  const { user, isInstructor } = useAuth()
  const { pathname: path, search, navigate } = useAppPath()
  const isPassword = path === PASSWORD_PATH || path === PASSWORD_RECOVERY_PATH
  const submissionOrigin = /\/forms\/submissions\//.test(path) ? new URLSearchParams(search).get('from') : null
  const activeTab: InstructorTab = isPassword ? 'account'
    : submissionOrigin === 'deck' ? 'agenda'
      : submissionOrigin === 'student' || submissionOrigin === 'swimmers' ? 'swimmers' : 'courses'
  const parentRoute = parseParentRoute(path)
  const parentPath = isPassword ? PARENT_ACCOUNT_PATH
    : parentRoute.kind === 'buds' ? PARENT_HOME_PATH
      : parentRoute.kind === 'enroll' || parentRoute.kind === 'waiver' ? PARENT_COURSES_PATH
        : PARENT_SWIMMERS_PATH
  const content = <div className={`mx-auto w-full py-5 ${wide ? 'max-w-4xl' : 'max-w-xl'} ${isInstructor ? 'px-margin-screen' : ''}`}>
    {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
    {action ? <div className="mt-3 flex justify-end">{action}</div> : null}
    <div className="mt-5">{children}</div>
  </div>
  return isInstructor
    ? <InstructorShell activeTab={activeTab} onNavigate={navigate} instructorName={user?.fullName ?? ''} screenTitle={title} onBack={onBack}>{content}</InstructorShell>
    : <ParentShell activePath={parentPath} onNavigate={navigate} screenTitle={title} onBack={onBack}>{content}</ParentShell>
}
