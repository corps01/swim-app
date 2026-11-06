import { lazy, Suspense, useEffect, useState } from 'react'
const PasswordPage = lazy(() => import('./pages/PasswordPage').then((module) => ({ default: module.PasswordPage })))
const PublicInstructorPage = lazy(() => import('./pages/PublicInstructorPage').then((module) => ({ default: module.PublicInstructorPage })))
const InstructorPublicPageSettings = lazy(() => import('./pages/instructor/InstructorPublicPageSettings').then((module) => ({ default: module.InstructorPublicPageSettings })))
const LoginRegisterPage = lazy(() => import('./pages/LoginRegisterPage').then((module) => ({ default: module.LoginRegisterPage })))
const EnrollChild = lazy(() => import('./pages/parent/EnrollChild').then((module) => ({ default: module.EnrollChild })))
const EditSwimmerPage = lazy(() => import('./pages/parent/EditSwimmerPage').then((module) => ({ default: module.EditSwimmerPage })))
const SwimmerDetail = lazy(() => import('./pages/parent/SwimmerDetail').then((module) => ({ default: module.SwimmerDetail })))
const ParentQuestionnairePage = lazy(() => import('./pages/parent/ParentQuestionnairePage').then((module) => ({ default: module.ParentQuestionnairePage })))
const ParentAccountPage = lazy(() => import('./pages/parent/ParentAccountPage').then((module) => ({ default: module.ParentAccountPage })))
const ParentSwimmersPage = lazy(() => import('./pages/parent/ParentSwimmersPage').then((module) => ({ default: module.ParentSwimmersPage })))
const ParentClassesPage = lazy(() => import('./pages/parent/ParentClassesPage').then((module) => ({ default: module.ParentClassesPage })))
const ParentClassDetail = lazy(() => import('./pages/parent/ClassDetail').then((module) => ({ default: module.ClassDetail })))
const InstructorAccountPage = lazy(() => import('./pages/instructor/InstructorAccountPage').then((module) => ({ default: module.InstructorAccountPage })))
const InstructorCreateClassPage = lazy(() => import('./pages/InstructorCreateClassPage').then((module) => ({ default: module.InstructorCreateClassPage })))
const InstructorTimeSlotPage = lazy(() => import('./pages/instructor/slots/InstructorTimeSlotPage').then((module) => ({ default: module.InstructorTimeSlotPage })))
const InstructorAgendaPage = lazy(() => import('./pages/instructor/InstructorAgendaPage').then((module) => ({ default: module.InstructorAgendaPage })))
const InstructorClassesPage = lazy(() => import('./pages/instructor/InstructorClassesPage').then((module) => ({ default: module.InstructorClassesPage })))
const InstructorEditClassPage = lazy(() => import('./pages/instructor/InstructorEditClassPage').then((module) => ({ default: module.InstructorEditClassPage })))
const InstructorSwimmersPage = lazy(() => import('./pages/instructor/InstructorSwimmersPage').then((module) => ({ default: module.InstructorSwimmersPage })))
const InstructorSwimmerDetail = lazy(() => import('./pages/instructor/SwimmerDetail').then((module) => ({ default: module.InstructorSwimmerDetail })))
const InstructorSessionPage = lazy(() => import('./pages/instructor/InstructorSessionPage').then((module) => ({ default: module.InstructorSessionPage })))
const InstructorProgressLogPage = lazy(() => import('./pages/instructor/InstructorProgressLogPage').then((module) => ({ default: module.InstructorProgressLogPage })))
const InstructorFormsPage = lazy(() => import('./pages/instructor/InstructorFormsPage').then((module) => ({ default: module.InstructorFormsPage })))
const InstructorFormBuilderPage = lazy(() => import('./pages/instructor/InstructorFormBuilderPage').then((module) => ({ default: module.InstructorFormBuilderPage })))
const InstructorSubmissionPage = lazy(() => import('./pages/instructor/InstructorSubmissionPage').then((module) => ({ default: module.InstructorSubmissionPage })))
const ClassDetail = lazy(() => import('./pages/instructor/ClassDetail').then((module) => ({ default: module.ClassDetail })))
const TodayHome = lazy(() => import('./pages/parent/TodayHome').then((module) => ({ default: module.TodayHome })))
const Settings = lazy(() => import('./pages/Settings').then((module) => ({ default: module.Settings })))
import { PASSWORD_PATH, PASSWORD_RECOVERY_PATH } from './lib/appNavigation'
import { INSTRUCTOR_PUBLIC_PAGE_PATH, matchPublicInstructorPath } from './lib/appNavigation'
import { useAuth } from './hooks/useAuth'
import { useAppPath } from './hooks/useAppPath'
import {
  INSTRUCTOR_ACCOUNT_PATH,
  INSTRUCTOR_CREATE_CLASS_PATH,
  INSTRUCTOR_CLASSES_PATH,
  INSTRUCTOR_FORM_NEW_PATH,
  INSTRUCTOR_FORMS_PATH,
  INSTRUCTOR_HOME_PATH,
  INSTRUCTOR_PROGRESS_LOG_PATH,
  INSTRUCTOR_SWIMMERS_PATH,
  LEGACY_INSTRUCTOR_ROSTER_PATH,
  instructorShareClassPath,
  isKnownInstructorPath,
  isKnownParentPath,
  classDetailBackPath,
  instructorBackTarget,
  instructorClassDetailPath,
  matchInstructorClassDetailPath,
  matchInstructorDeckPath,
  matchInstructorManageClassPath,
  matchInstructorTimeSlotPath,
  matchInstructorSwimmerPath,
  legacyInstructorSwimmerTab,
  instructorSwimmerPath,
  matchLegacyClassDetailPath,
  PARENT_ACCOUNT_PATH,
  PARENT_CLASSES_PATH,
  PARENT_HOME_PATH,
  parentBackTarget,
  parentSwimmerClassPath,
  PARENT_SWIMMERS_PATH,
  SETTINGS_PATH,
  parentSwimmerPath,
  parseParentRoute,
  submissionBackPath,
} from './lib/appNavigation'
import { markQuestionnaireSigned } from './lib/questionnaireNotice'
import { useAuthNavigationGate, useRoleHomeRedirect } from './hooks/useRoleHomeRedirect'
import { clearStoredPendingInviteCode } from './lib/pendingInvite'

function RouteResolvingScreen() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-surface px-margin-screen text-body-md text-on-surface-variant">
      Loading…
    </div>
  )
}

export default function App() {
  return (
    <Suspense fallback={<RouteResolvingScreen />}>
      <AppRoutes />
    </Suspense>
  )
}

function AppRoutes() {
  const { loading, signedIn, isInstructor, user, signOut } = useAuth()
  const { pathname, search, navigate, replace, goBack } = useAppPath()
  const [homeRefreshKey, setHomeRefreshKey] = useState(0)

  const authReady = !loading
  useRoleHomeRedirect({ authReady, user, pathname, navigate })
  const { blocking: navigationGate } = useAuthNavigationGate(authReady, user)

  useEffect(() => {
    if (!authReady || !signedIn || matchPublicInstructorPath(pathname) || pathname === PASSWORD_PATH || pathname === PASSWORD_RECOVERY_PATH) return
    if (isInstructor) {
      if (pathname === LEGACY_INSTRUCTOR_ROSTER_PATH) {
        replace(INSTRUCTOR_SWIMMERS_PATH + search)
        return
      }
      const legacyClassId = matchLegacyClassDetailPath(pathname)
      if (legacyClassId) {
        replace(`${instructorClassDetailPath(legacyClassId)}${search}`)
        return
      }
      const swimmerRoute = matchInstructorSwimmerPath(pathname)
      if (swimmerRoute && !swimmerRoute.tab) {
        replace(
          instructorSwimmerPath(swimmerRoute.childId, {
            tab: legacyInstructorSwimmerTab(search) ?? 'activity',
            from: new URLSearchParams(search).get('from') ?? undefined,
          }),
        )
        return
      }
      if (!isKnownInstructorPath(pathname)) {
        replace(INSTRUCTOR_HOME_PATH)
      }
      return
    }
    const activityChildId = pathname.match(/^\/swimmers\/([^/]+)\/activity\/?$/)?.[1]
    if (activityChildId) {
      replace(`${parentSwimmerPath(activityChildId)}${search}`)
      return
    }
    if (!isKnownParentPath(pathname)) {
      replace(PARENT_HOME_PATH)
    }
  }, [authReady, signedIn, isInstructor, pathname, search, replace])

  async function handleSignOut() {
    await signOut()
    navigate(PARENT_HOME_PATH)
  }

  const publicInstructorId = matchPublicInstructorPath(pathname)
  if (publicInstructorId) return <PublicInstructorPage key={publicInstructorId} instructorId={publicInstructorId} />

  if (!authReady || navigationGate) {
    return <RouteResolvingScreen />
  }

  if (pathname === PASSWORD_PATH || pathname === PASSWORD_RECOVERY_PATH) return <PasswordPage key={pathname} recovery={pathname === PASSWORD_RECOVERY_PATH} />

  if (!signedIn) {
    return <LoginRegisterPage />
  }

  if (pathname === SETTINGS_PATH) {
    return (
      <Settings
        onBack={() => goBack(isInstructor ? INSTRUCTOR_ACCOUNT_PATH : PARENT_ACCOUNT_PATH)}
      />
    )
  }

  if (isInstructor) {
    if (pathname === INSTRUCTOR_PUBLIC_PAGE_PATH) return <InstructorPublicPageSettings />
    if (pathname === INSTRUCTOR_CREATE_CLASS_PATH) {
      return (
        <InstructorCreateClassPage
          onBack={() => goBack(instructorBackTarget(search, INSTRUCTOR_CLASSES_PATH))}
          onCreated={(created) => replace(instructorShareClassPath(created.id))}
        />
      )
    }

    const deckClassId = matchInstructorDeckPath(pathname)
    if (deckClassId) {
      return <InstructorSessionPage key={`${deckClassId}:${new URLSearchParams(search).get('date') ?? ''}`} classId={deckClassId} onNavigate={navigate} />
    }

    const timeSlotRoute = matchInstructorTimeSlotPath(pathname)
    if (timeSlotRoute) {
      return (
        <InstructorTimeSlotPage
          key={`${timeSlotRoute.classId}-${timeSlotRoute.slotStart}`}
          classId={timeSlotRoute.classId}
          slotStart={timeSlotRoute.slotStart}
          onNavigate={navigate}
        />
      )
    }

    const slotsClassId = pathname.match(/^\/instructor\/classes\/([^/]+)\/slots\/?$/)?.[1]
    if (slotsClassId) {
      replace(instructorClassDetailPath(slotsClassId, { tab: 'schedule', from: 'classes' }))
      return <RouteResolvingScreen />
    }

    const classDetailId = matchInstructorClassDetailPath(pathname)
    if (classDetailId) {
      return (
        <ClassDetail
          key={classDetailId}
          classId={classDetailId}
          onBack={() => goBack(classDetailBackPath(search, classDetailId))}
          onNavigate={navigate}
        />
      )
    }

    const manageClassId = matchInstructorManageClassPath(pathname)
    if (manageClassId) {
      replace(instructorClassDetailPath(manageClassId, { tab: 'roster', from: 'classes' }))
      return <RouteResolvingScreen />
    }

    const shareClassMatch = pathname.match(/^\/instructor\/classes\/([^/]+)\/share\/?$/)
    if (shareClassMatch?.[1]) {
      replace(instructorClassDetailPath(shareClassMatch[1], { tab: 'share', from: 'classes' }))
      return <RouteResolvingScreen />
    }

    const editClassMatch = pathname.match(/^\/instructor\/classes\/([^/]+)\/edit\/?$/)
    if (editClassMatch?.[1]) {
      return (
        <InstructorEditClassPage
          key={editClassMatch[1]}
          classId={editClassMatch[1]}
          onBack={() => {
            const params = new URLSearchParams(search)
            const from = params.get('from')
            return goBack(
              instructorClassDetailPath(editClassMatch[1], {
                from: from === 'classes' || from === 'swimmers' ? from : undefined,
                date: params.get('date') ?? undefined,
                tab: 'schedule',
              }),
            )
          }}
        />
      )
    }

    if (pathname === INSTRUCTOR_PROGRESS_LOG_PATH) {
      return <InstructorProgressLogPage />
    }

    if (pathname === INSTRUCTOR_CLASSES_PATH) {
      return (
        <InstructorClassesPage
          onNavigate={navigate}
          onNewClass={() => navigate(INSTRUCTOR_CREATE_CLASS_PATH)}
        />
      )
    }

    if (pathname === LEGACY_INSTRUCTOR_ROSTER_PATH) {
      return <RouteResolvingScreen />
    }

    const instructorSwimmer = matchInstructorSwimmerPath(pathname)
    if (instructorSwimmer) {
      return (
        <InstructorSwimmerDetail
          childId={instructorSwimmer.childId}
          tab={instructorSwimmer.tab ?? 'activity'}
          onNavigate={navigate}
        />
      )
    }

    if (pathname === INSTRUCTOR_SWIMMERS_PATH) {
      return <InstructorSwimmersPage onNavigate={navigate} />
    }

    if (pathname === INSTRUCTOR_ACCOUNT_PATH) {
      return <InstructorAccountPage onNavigate={navigate} onSignOut={handleSignOut} />
    }

    if (pathname === INSTRUCTOR_FORMS_PATH) {
      return (
        <InstructorFormsPage onNavigate={navigate} />
      )
    }

    if (pathname === INSTRUCTOR_FORM_NEW_PATH) {
      return (
        <InstructorFormBuilderPage
          templateId={null}
          onBack={() => goBack(INSTRUCTOR_FORMS_PATH)}
          onSaved={() => goBack(INSTRUCTOR_FORMS_PATH)}
        />
      )
    }

    const submissionMatch = pathname.match(/^\/instructor\/forms\/submissions\/([^/]+)\/?$/)
    if (submissionMatch?.[1]) {
      return (
        <InstructorSubmissionPage
          key={submissionMatch[1]}
          submissionId={submissionMatch[1]}
          onBack={() => goBack(submissionBackPath(search))}
        />
      )
    }

    const editFormMatch = pathname.match(/^\/instructor\/forms\/([^/]+)\/edit\/?$/)
    if (editFormMatch?.[1]) {
      return (
        <InstructorFormBuilderPage
          key={editFormMatch[1]}
          templateId={editFormMatch[1]}
          onBack={() => goBack(INSTRUCTOR_FORMS_PATH)}
          onSaved={() => goBack(INSTRUCTOR_FORMS_PATH)}
        />
      )
    }

    return (
      <InstructorAgendaPage
        onNavigate={navigate}
        onNewClass={() => navigate(`${INSTRUCTOR_CREATE_CLASS_PATH}?from=${encodeURIComponent(INSTRUCTOR_HOME_PATH)}`)}
      />
    )
  }

  const parentRoute = parseParentRoute(pathname)

  if (parentRoute.kind === 'enroll') {
    const returnPath = parentBackTarget(search, PARENT_SWIMMERS_PATH)
    return (
      <EnrollChild
        onSignOut={handleSignOut}
        onBack={() => goBack(returnPath)}
        onFinished={() => {
          clearStoredPendingInviteCode()
          setHomeRefreshKey((key) => key + 1)
          goBack(returnPath)
        }}
      />
    )
  }

  if (parentRoute.kind === 'edit') {
    return (
      <EditSwimmerPage
        key={parentRoute.childId}
        childId={parentRoute.childId}
        onSignOut={handleSignOut}
        onBack={() => goBack(parentSwimmerPath(parentRoute.childId))}
        onSaved={() => {
          setHomeRefreshKey((key) => key + 1)
          goBack(parentSwimmerPath(parentRoute.childId))
        }}
      />
    )
  }

  if (parentRoute.kind === 'swimmer' || parentRoute.kind === 'activity') {
    return (
      <SwimmerDetail
        key={parentRoute.childId}
        childId={parentRoute.childId}
        onNavigate={navigate}
      />
    )
  }

  if (parentRoute.kind === 'questionnaire' || parentRoute.kind === 'buds' || parentRoute.kind === 'waiver') {
    const classId = new URLSearchParams(search).get('classId')
    const returnPath =
      parentRoute.kind === 'buds'
        ? PARENT_HOME_PATH
        : parentRoute.kind === 'waiver' && classId
          ? parentSwimmerClassPath(parentRoute.childId, classId)
          : parentSwimmerPath(parentRoute.childId)
    return (
      <ParentQuestionnairePage
        key={`${parentRoute.kind}-${parentRoute.childId}`}
        childId={parentRoute.childId}
        onBack={() => goBack(returnPath)}
        onFinished={() => {
          markQuestionnaireSigned()
          setHomeRefreshKey((key) => key + 1)
          goBack(returnPath)
        }}
      />
    )
  }

  if (parentRoute.kind === 'account') {
    return <ParentAccountPage onNavigate={navigate} onSignOut={handleSignOut} />
  }

  if (parentRoute.kind === 'swimmerClass') {
    return (
      <ParentClassDetail
        key={parentRoute.classId}
        classId={parentRoute.classId}
        onBack={() => goBack(parentBackTarget(search, PARENT_CLASSES_PATH))}
        onNavigate={navigate}
      />
    )
  }

  if (parentRoute.kind === 'classes') {
    return <ParentClassesPage key={homeRefreshKey} onNavigate={navigate} />
  }

  if (parentRoute.kind === 'swimmers') {
    return (
      <ParentSwimmersPage
        key={homeRefreshKey}
        onNavigate={navigate}
      />
    )
  }

  return (
    <TodayHome key={homeRefreshKey} onNavigate={navigate} />
  )
}
