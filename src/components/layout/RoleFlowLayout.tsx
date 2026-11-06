import type { ReactNode } from 'react'
import type { AppLayoutProps } from './AppLayout'
import { InstructorShell } from '../navigation/InstructorShell'
import { ParentShell } from '../navigation/ParentShell'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { PARENT_ACCOUNT_PATH, PARENT_CLASSES_PATH, PARENT_HOME_PATH, PARENT_SWIMMERS_PATH, INSTRUCTOR_FORMS_PATH, PASSWORD_PATH, PASSWORD_RECOVERY_PATH, parseParentRoute, type InstructorTab } from '../../lib/appNavigation'
import { PageTopBar } from '../ui'

/** Shared chrome for routed forms, including loading and error states. */
export function RoleFlowLayout({ children, title, subtitle, onBack, backLabel, wide, action }: AppLayoutProps & { action?: ReactNode }) {
  const { user, isInstructor } = useAuth()
  const { pathname: path, navigate } = useAppPath()
  const isPassword = path === PASSWORD_PATH || path === PASSWORD_RECOVERY_PATH
  const activeTab: InstructorTab = isPassword ? 'account' : path.startsWith(`${INSTRUCTOR_FORMS_PATH}/`) ? 'forms' : 'classes'
  const parentRoute = parseParentRoute(path)
  const parentPath = isPassword ? PARENT_ACCOUNT_PATH
    : parentRoute.kind === 'buds' ? PARENT_HOME_PATH
      : parentRoute.kind === 'enroll' || parentRoute.kind === 'waiver' ? PARENT_CLASSES_PATH
        : PARENT_SWIMMERS_PATH
  const content = <div className={`mx-auto w-full py-5 ${wide ? 'max-w-4xl' : 'max-w-xl'} ${isInstructor ? 'px-margin-screen' : ''}`}>
    {onBack && <PageTopBar onBack={onBack} backLabel={backLabel ?? 'Back'} action={action} />}
    <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
    {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
    <div className="mt-5">{children}</div>
  </div>
  return isInstructor
    ? <InstructorShell activeTab={activeTab} onNavigate={navigate} instructorName={user?.fullName ?? ''}>{content}</InstructorShell>
    : <ParentShell activePath={parentPath} onNavigate={navigate} screenTitle={title}>{content}</ParentShell>
}
