import type { ReactNode } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { ParentShell } from '../../components/navigation/ParentShell'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { INSTRUCTOR_PAYMENTS_PATH, PARENT_PAYMENTS_PATH } from '../../lib/appNavigation'
export function PaymentShell({ title, children, backPath, wideContent, confirmNavigation }: { title: string; children: ReactNode; backPath?: string; wideContent?: boolean; confirmNavigation?: (proceed: () => void) => void }) {
 const { isInstructor, user } = useAuth(), { navigate, goBack, pathname, search } = useAppPath()
 const back = (path: string) => () => confirmNavigation ? confirmNavigation(() => goBack(path)) : goBack(path)
 // The Payments tab itself has nowhere to go back to; a receipt or booking inside it does.
 const root = !backPath && !/[?&](receipt|booking)=/.test(search) && (pathname === PARENT_PAYMENTS_PATH || pathname === INSTRUCTOR_PAYMENTS_PATH)
 const content = <div className="flex flex-col gap-4 bg-surface pb-10 pt-5 text-slate-900 [&_input:not([type=checkbox])]:rounded-lg [&_input:not([type=checkbox])]:border [&_input:not([type=checkbox])]:border-slate-300 [&_input:not([type=checkbox])]:bg-white">{children}</div>
 return isInstructor ? <InstructorShell activeTab="payments" onNavigate={navigate} instructorName={user?.fullName ?? ''} wideContent screenTitle={title} onBack={root ? undefined : back(backPath ?? INSTRUCTOR_PAYMENTS_PATH)} confirmNavigation={confirmNavigation}><div className="px-margin-screen">{content}</div></InstructorShell>
 : <ParentShell wideContent={wideContent} activePath={PARENT_PAYMENTS_PATH} onNavigate={navigate} screenTitle={title} onBack={root ? undefined : back(PARENT_PAYMENTS_PATH)} confirmNavigation={confirmNavigation}>{content}</ParentShell>
}
