import { lazy, Suspense, useEffect, useState } from 'react'
const StudentBillingPage = lazy(() => import('./pages/payments/StudentBillingPage').then(m => ({ default: m.StudentBillingPage })))
const PaymentPlanPage = lazy(() => import('./pages/payments/PaymentPlanPage').then(m => ({ default: m.PaymentPlanPage })))
const PaymentDocumentsPage = lazy(() => import('./pages/payments/PaymentDocumentsPage').then(m => ({ default: m.PaymentDocumentsPage })))
const PaymentDocumentSettingsPage = lazy(() => import('./pages/payments/PaymentDocumentSettingsPage').then(m => ({ default: m.PaymentDocumentSettingsPage })))
const ParentPaymentDemoPage = lazy(() => import('./pages/parent/ParentPaymentsPage').then(m => ({ default: m.ParentPaymentDemoPage })))
import { NotificationCenter } from './pages/NotificationCenter'
import { INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH, matchBillingEnrollmentPath } from './lib/appNavigation'
const ParentDocumentHistoryPage = lazy(() => import('./pages/parent/ParentDocumentHistoryPage').then((module) => ({ default: module.ParentDocumentHistoryPage })))
const PasswordPage = lazy(() => import('./pages/PasswordPage').then((module) => ({ default: module.PasswordPage })))
const PublicInstructorPage = lazy(() => import('./pages/PublicInstructorPage').then((module) => ({ default: module.PublicInstructorPage })))
const InstructorPublicPageSettings = lazy(() => import('./pages/instructor/InstructorPublicPageSettings').then((module) => ({ default: module.InstructorPublicPageSettings })))
const InstructorBrandingPage = lazy(() => import('./pages/instructor/InstructorBrandingPage').then((module) => ({ default: module.InstructorBrandingPage })))
const InstructorLocationsPage = lazy(() => import('./pages/instructor/InstructorLocationsPage').then((module) => ({ default: module.InstructorLocationsPage })))
const InstructorCourseTypesPage = lazy(() => import('./pages/instructor/InstructorCourseTypesPage').then((module) => ({ default: module.InstructorCourseTypesPage })))
const InstructorPaymentsPage = lazy(() => import('./pages/instructor/InstructorPaymentsPage').then((module) => ({ default: module.InstructorPaymentsPage })))
const InstructorPaymentReportsPage = lazy(() => import('./pages/instructor/InstructorPaymentReportsPage').then((module) => ({ default: module.InstructorPaymentReportsPage })))
const InstructorPaymentSettingsPage = lazy(() => import('./pages/instructor/InstructorPaymentSettingsPage').then((module) => ({ default: module.InstructorPaymentSettingsPage })))
const InstructorPaymentProviderPage = lazy(() => import('./pages/instructor/InstructorPaymentProviderPage').then((module) => ({ default: module.InstructorPaymentProviderPage })))
const ParentSessionPage = lazy(() => import('./pages/parent/ParentSessionPage'))
const ParentSchedulePage = lazy(() => import('./pages/parent/ParentSchedulePage'))
const PublicSessionPage = lazy(() => import('./pages/PublicSessionPage'))
const InstructorRequestsPage = lazy(() => import('./pages/instructor/InstructorRequestsPage'))
const InstructorScheduleChangePage = lazy(() => import('./pages/instructor/InstructorScheduleChangePage'))
const InstructorFamilyPage = lazy(() => import('./pages/instructor/InstructorFamilyPage'))
const InstructorMessagesPage = lazy(() => import('./pages/instructor/InstructorMessagesPage'))
const InstructorMetricsPage = lazy(() => import('./pages/instructor/InstructorMetricsPage'))
const InstructorBillingReviewsPage = lazy(() => import('./pages/instructor/InstructorBillingReviewsPage'))
const InstructorCoursePolicyPage = lazy(() => import('./pages/instructor/InstructorCoursePolicyPage'))
const InstructorProgressQueuePage = lazy(() => import('./pages/instructor/InstructorProgressQueuePage'))
const LoginRegisterPage = lazy(() => import('./pages/LoginRegisterPage').then((module) => ({ default: module.LoginRegisterPage })))
const EnrollChild = lazy(() => import('./pages/parent/EnrollChild').then((module) => ({ default: module.EnrollChild })))
const EditSwimmerPage = lazy(() => import('./pages/parent/EditSwimmerPage').then((module) => ({ default: module.EditSwimmerPage })))
const CreateSwimmerPage = lazy(() => import('./pages/parent/CreateSwimmerPage').then((module) => ({ default: module.CreateSwimmerPage })))
const SwimmerDetail = lazy(() => import('./pages/parent/SwimmerDetail').then((module) => ({ default: module.SwimmerDetail })))
const ParentQuestionnairePage = lazy(() => import('./pages/parent/ParentQuestionnairePage').then((module) => ({ default: module.ParentQuestionnairePage })))
const ParentAccountPage = lazy(() => import('./pages/parent/ParentAccountPage').then((module) => ({ default: module.ParentAccountPage })))
const ParentPaymentsPage = lazy(() => import('./pages/parent/ParentPaymentsPage').then((module) => ({ default: module.ParentPaymentsPage })))
const ParentPaymentCheckoutPage = lazy(() => import('./pages/parent/ParentPaymentCheckoutPage').then((module) => ({ default: module.ParentPaymentCheckoutPage })))
const ParentSwimmersPage = lazy(() => import('./pages/parent/ParentSwimmersPage').then((module) => ({ default: module.ParentSwimmersPage })))
const ParentCoursesPage = lazy(() => import('./pages/parent/ParentCoursesPage').then((module) => ({ default: module.ParentCoursesPage })))
const InstructorOpenings = lazy(() => import('./pages/instructor/InstructorOpenings'))
const FamilyOpeningPreferences = lazy(() => import('./pages/parent/FamilyOpeningPreferences'))
const ParentWaitlistsPage = lazy(() => import('./pages/parent/ParentWaitlistsPage').then((module) => ({ default: module.ParentWaitlistsPage })))
const BookingReviewPage = lazy(() => import('./pages/parent/BookingReviewPage'))
const ParentBookingsPage = lazy(() => import('./pages/parent/ParentBookingsPage').then((module) => ({ default: module.ParentBookingsPage })))
const ParentCourseDetail = lazy(() => import('./pages/parent/CourseDetail').then((module) => ({ default: module.CourseDetail })))
const InstructorAccountPage = lazy(() => import('./pages/instructor/InstructorAccountPage').then((module) => ({ default: module.InstructorAccountPage })))
const InstructorCreateCoursePage = lazy(() => import('./pages/InstructorCreateCoursePage').then((module) => ({ default: module.InstructorCreateCoursePage })))
const InstructorTimeSlotPage = lazy(() => import('./pages/instructor/slots/InstructorTimeSlotPage').then((module) => ({ default: module.InstructorTimeSlotPage })))
const InstructorAgendaPage = lazy(() => import('./pages/instructor/InstructorAgendaPage').then((module) => ({ default: module.InstructorAgendaPage })))
const InstructorCoursesPage = lazy(() => import('./pages/instructor/InstructorCoursesPage').then((module) => ({ default: module.InstructorCoursesPage })))
const InstructorEditCoursePage = lazy(() => import('./pages/instructor/InstructorEditCoursePage').then((module) => ({ default: module.InstructorEditCoursePage })))
const InstructorSwimmersPage = lazy(() => import('./pages/instructor/InstructorSwimmersPage').then((module) => ({ default: module.InstructorSwimmersPage })))
const InstructorSwimmerDetail = lazy(() => import('./pages/instructor/SwimmerDetail').then((module) => ({ default: module.InstructorSwimmerDetail })))
const InstructorSessionPage = lazy(() => import('./pages/instructor/InstructorSessionPage').then((module) => ({ default: module.InstructorSessionPage })))
const InstructorProgressLogPage = lazy(() => import('./pages/instructor/InstructorProgressLogPage').then((module) => ({ default: module.InstructorProgressLogPage })))
const InstructorFormBuilderPage = lazy(() => import('./pages/instructor/InstructorFormBuilderPage').then((module) => ({ default: module.InstructorFormBuilderPage })))
const InstructorSubmissionPage = lazy(() => import('./pages/instructor/InstructorSubmissionPage').then((module) => ({ default: module.InstructorSubmissionPage })))
const CourseDetail = lazy(() => import('./pages/instructor/CourseDetail').then((module) => ({ default: module.CourseDetail })))
const CourseWaitlistPage = lazy(() => import('./pages/instructor/CourseWaitlistPage').then((module) => ({ default: module.CourseWaitlistPage })))
const TodayHome = lazy(() => import('./pages/parent/TodayHome').then((module) => ({ default: module.TodayHome })))
const Settings = lazy(() => import('./pages/Settings').then((module) => ({ default: module.Settings })))
import { PASSWORD_PATH, PASSWORD_RECOVERY_PATH, matchPublicSessionPath, PARENT_SESSION_PATH, PARENT_SCHEDULE_PATH, INSTRUCTOR_REQUESTS_PATH, INSTRUCTOR_SCHEDULE_CHANGE_PATH, INSTRUCTOR_METRICS_PATH, INSTRUCTOR_BILLING_REVIEWS_PATH, INSTRUCTOR_PROGRESS_QUEUE_PATH, matchInstructorFamilyPath, matchInstructorMessagesPath, matchInstructorCoursePolicyPath } from './lib/appNavigation'
import { INSTRUCTOR_OPENINGS_PATH, waitlistInstructor, INSTRUCTOR_BRANDING_PATH, INSTRUCTOR_COURSE_TYPES_PATH, INSTRUCTOR_LOCATIONS_PATH, INSTRUCTOR_PUBLIC_PAGE_PATH, matchPublicInstructorPath } from './lib/appNavigation'
import { useAuth } from './hooks/useAuth'
import { InstructorShell } from './components/navigation/InstructorShell'
import { ParentShell } from './components/navigation/ParentShell'
import { LoadingBrand } from './components/layout/LoadingBrand'
import { useAppPath } from './hooks/useAppPath'
import {
  INSTRUCTOR_ACCOUNT_PATH,
  INSTRUCTOR_PAYMENTS_PATH,
  INSTRUCTOR_PAYMENT_REPORTS_PATH,
  INSTRUCTOR_PAYMENT_SETTINGS_PATH,
  INSTRUCTOR_PAYMENT_PROVIDERS_PATH,
  DEMO_PARENT_PAYMENTS_PATH,
  DEMO_PARENT_PAYMENT_CHECKOUT_PATH,
  INSTRUCTOR_CREATE_COURSE_PATH,
  INSTRUCTOR_COURSES_PATH,
  PARENT_WAITLIST_PATH,
  PARENT_BOOKINGS_PATH,
  INSTRUCTOR_FORM_NEW_PATH,
  INSTRUCTOR_FORMS_PATH,
  INSTRUCTOR_HOME_PATH,
  INSTRUCTOR_PROGRESS_LOG_PATH,
  INSTRUCTOR_SWIMMERS_PATH,
  LEGACY_INSTRUCTOR_ROSTER_PATH,
  instructorShareCoursePath,
  isKnownInstructorPath,
  isKnownParentPath,
  courseDetailBackPath,
  instructorBackTarget,
  instructorCourseDetailPath,
  matchInstructorCourseDetailPath,
  matchInstructorDeckPath,
  matchInstructorManageCoursePath,
  matchInstructorTimeSlotPath,
  matchInstructorSwimmerPath,
  legacyInstructorSwimmerTab,
  instructorSwimmerPath,
  matchLegacyCourseDetailPath,
  PARENT_ACCOUNT_PATH,
  PARENT_DISCOVER_PATH,
  PARENT_ENROLL_PATH,
  BOOKING_REVIEW_PATH,
  PARENT_PAYMENTS_PATH,
  PARENT_PAYMENT_CHECKOUT_PATH,
  PARENT_COURSES_PATH,
  PARENT_HOME_PATH,
  parentBackTarget,
  parentSwimmerCoursePath,
  PARENT_SWIMMERS_PATH,
  SETTINGS_PATH,
  NOTIFICATIONS_PATH,
  parentSwimmerPath,
  parseParentRoute,
  canonicalCoursePath,
  submissionBackPath,
} from './lib/appNavigation'
import { markQuestionnaireSigned } from './lib/questionnaireNotice'
import { useAuthNavigationGate, useRoleHomeRedirect } from './hooks/useRoleHomeRedirect'
import { clearStoredPendingInviteCode } from './lib/pendingInvite'

function RouteLoadingShell({ pathname, onNavigate }: {
  pathname: string
  onNavigate: (path: string) => void
}) {
  const { user, isInstructor } = useAuth()
  const content = <LoadingBrand inline />
  if (isInstructor) {
    const activeTab = [INSTRUCTOR_COURSES_PATH, INSTRUCTOR_FORMS_PATH, INSTRUCTOR_OPENINGS_PATH].some(path => pathname.startsWith(path)) || (pathname === INSTRUCTOR_PROGRESS_LOG_PATH && new URLSearchParams(window.location.search).has('courseId')) ? 'courses'
      : pathname.startsWith(INSTRUCTOR_SWIMMERS_PATH) || pathname === LEGACY_INSTRUCTOR_ROSTER_PATH || matchInstructorFamilyPath(pathname) || pathname.startsWith('/instructor/progress/') ? 'swimmers'
      : pathname.startsWith(INSTRUCTOR_PAYMENTS_PATH) ? 'payments'
      : pathname.startsWith(INSTRUCTOR_ACCOUNT_PATH) || matchInstructorMessagesPath(pathname) || pathname === SETTINGS_PATH || pathname === NOTIFICATIONS_PATH ? 'account' : 'agenda'
    return <InstructorShell activeTab={activeTab} onNavigate={onNavigate} instructorName={user?.fullName ?? ''}>{content}</InstructorShell>
  }
  const activePath = pathname === SETTINGS_PATH || pathname === NOTIFICATIONS_PATH ? PARENT_ACCOUNT_PATH
    : [PARENT_BOOKINGS_PATH, PARENT_WAITLIST_PATH, PARENT_ENROLL_PATH].some(path => pathname === path || pathname.startsWith(`${path}/`)) ? PARENT_COURSES_PATH
    : [PARENT_COURSES_PATH, PARENT_SWIMMERS_PATH, PARENT_PAYMENTS_PATH, PARENT_ACCOUNT_PATH]
    .find(path => pathname === path || pathname.startsWith(`${path}/`)) ?? PARENT_HOME_PATH
  return <ParentShell activePath={activePath} onNavigate={onNavigate}>{content}</ParentShell>
}

export default function App() {
  const { loading, signedIn } = useAuth()
  const { pathname, search, navigate, replace, goBack } = useAppPath({ includeCalendarSearch: false })
  const publicRoute = Boolean(matchPublicInstructorPath(pathname) ?? matchPublicSessionPath(pathname))
  const fallback = loading ? <LoadingBrand label="Starting app…" />
    : signedIn && !publicRoute && pathname !== PASSWORD_PATH && pathname !== PASSWORD_RECOVERY_PATH
      ? <RouteLoadingShell pathname={pathname} onNavigate={navigate} />
      : <LoadingBrand />
  return (
    <Suspense fallback={fallback}>
      <AppRoutes pathname={pathname} search={search} navigate={navigate} replace={replace} goBack={goBack} loading={loading} />
    </Suspense>
  )
}

function AppRoutes({ pathname, search, navigate, replace, goBack, loading }: ReturnType<typeof useAppPath> & { loading: boolean }) {
  const { signedIn, isInstructor, user, signOut } = useAuth()
  const [homeRefreshKey, setHomeRefreshKey] = useState(0)

  const authReady = !loading
  useRoleHomeRedirect({ authReady, user, pathname, replace })
  const { blocking: navigationGate } = useAuthNavigationGate(authReady, user)

  useEffect(() => {
    if (!authReady || !signedIn || matchPublicInstructorPath(pathname) || matchPublicSessionPath(pathname) || pathname === PASSWORD_PATH || pathname === PASSWORD_RECOVERY_PATH || (import.meta.env.DEV && (pathname === DEMO_PARENT_PAYMENTS_PATH || pathname === DEMO_PARENT_PAYMENT_CHECKOUT_PATH))) return
    if (!isInstructor && pathname === PARENT_PAYMENT_CHECKOUT_PATH) {
      replace(PARENT_PAYMENTS_PATH)
      return
    }
    const canonicalPath = canonicalCoursePath(pathname, search)
    if (canonicalPath) {
      replace(canonicalPath)
      return
    }
    if (isInstructor) {
      if (pathname === INSTRUCTOR_FORMS_PATH) {
        replace(INSTRUCTOR_COURSES_PATH)
        return
      }
      if (pathname === LEGACY_INSTRUCTOR_ROSTER_PATH) {
        replace(INSTRUCTOR_SWIMMERS_PATH + search)
        return
      }
      const aliasCourseId = matchInstructorManageCoursePath(pathname)
        ?? pathname.match(/^\/instructor\/courses\/([^/]+)\/(?:slots|share)\/?$/)?.[1]
      if (aliasCourseId) {
        const tab = /\/slots\/?$/.test(pathname) ? 'schedule' : /\/share\/?$/.test(pathname) ? 'share' : 'roster'
        const params = new URLSearchParams(search)
        params.set('tab', tab)
        if (!params.has('from')) params.set('from', 'courses')
        replace(`${instructorCourseDetailPath(aliasCourseId)}?${params.toString()}`)
        return
      }
      const legacyCourseId = matchLegacyCourseDetailPath(pathname)
      if (legacyCourseId) {
        replace(`${instructorCourseDetailPath(legacyCourseId)}${search}`)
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
    if (pathname === PARENT_DISCOVER_PATH) {
      replace(PARENT_ENROLL_PATH + search)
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

  if (matchPublicSessionPath(pathname)) return <PublicSessionPage key={pathname} />

  if (!authReady) return <LoadingBrand label="Starting app…" />
  if (navigationGate) return <RouteLoadingShell pathname={pathname} onNavigate={navigate} />

  if (pathname === PASSWORD_PATH || pathname === PASSWORD_RECOVERY_PATH) return <PasswordPage key={pathname} recovery={pathname === PASSWORD_RECOVERY_PATH} />

  if (import.meta.env.DEV && pathname === DEMO_PARENT_PAYMENTS_PATH) {
    return <ParentPaymentDemoPage />
  }

  if (import.meta.env.DEV && pathname === DEMO_PARENT_PAYMENT_CHECKOUT_PATH) {
    return <ParentPaymentCheckoutPage />
  }

  if (!signedIn) {
    return <LoginRegisterPage />
  }

  if (pathname === NOTIFICATIONS_PATH && user) {
    return <NotificationCenter key={user.id} search={search} navigate={navigate}
      back={() => goBack(isInstructor ? INSTRUCTOR_HOME_PATH : PARENT_HOME_PATH)} />
  }

  if (pathname === SETTINGS_PATH) {
    return (
      <Settings
        onBack={() => goBack(isInstructor ? INSTRUCTOR_ACCOUNT_PATH : PARENT_ACCOUNT_PATH)}
      />
    )
  }

  if (isInstructor) {
    if (pathname === INSTRUCTOR_REQUESTS_PATH) return <InstructorRequestsPage key={user?.id} />
    if (pathname === INSTRUCTOR_SCHEDULE_CHANGE_PATH) return <InstructorScheduleChangePage key={search} />
    if (pathname === INSTRUCTOR_METRICS_PATH) return <InstructorMetricsPage key={user?.id} />
    if (pathname === INSTRUCTOR_BILLING_REVIEWS_PATH) return <InstructorBillingReviewsPage key={user?.id} />
    if (pathname === INSTRUCTOR_PROGRESS_QUEUE_PATH) return <InstructorProgressQueuePage key={user?.id} />
    const family = matchInstructorFamilyPath(pathname)
    if (family) return <InstructorFamilyPage key={family.parentId} />
    if (matchInstructorMessagesPath(pathname)) return <InstructorMessagesPage key={user?.id} />
    const policyCourseId = matchInstructorCoursePolicyPath(pathname)
    if (policyCourseId) return <InstructorCoursePolicyPage key={policyCourseId} />
    if (pathname === INSTRUCTOR_OPENINGS_PATH) return <InstructorOpenings key={user?.id} />
    const waitlistMatch = pathname.match(/^\/instructor\/courses\/([^/]+)\/waitlist\/?$/)
    if (waitlistMatch?.[1]) return <CourseWaitlistPage courseId={waitlistMatch[1]} onNavigate={navigate} />
    if (pathname === INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH) return <PaymentDocumentSettingsPage />
    const billing = matchBillingEnrollmentPath(pathname, true)
    if (billing) return billing.view === 'plan' ? <PaymentPlanPage key={billing.id} id={billing.id} /> : billing.view === 'documents' ? <PaymentDocumentsPage key={billing.id} id={billing.id} /> : <StudentBillingPage key={billing.id} id={billing.id} />
    if (pathname === INSTRUCTOR_BRANDING_PATH) return <InstructorBrandingPage />
    if (pathname === INSTRUCTOR_LOCATIONS_PATH) return <InstructorLocationsPage />
    if (pathname === INSTRUCTOR_COURSE_TYPES_PATH) return <InstructorCourseTypesPage />
    if (pathname === INSTRUCTOR_PAYMENTS_PATH) return <InstructorPaymentsPage />
    if (pathname === INSTRUCTOR_PAYMENT_REPORTS_PATH) return <InstructorPaymentReportsPage />
    if (pathname === INSTRUCTOR_PAYMENT_SETTINGS_PATH) return <InstructorPaymentSettingsPage />
    if (pathname === INSTRUCTOR_PAYMENT_PROVIDERS_PATH) return <InstructorPaymentProviderPage />
    if (pathname === INSTRUCTOR_PUBLIC_PAGE_PATH) return <InstructorPublicPageSettings />
    if (pathname === INSTRUCTOR_CREATE_COURSE_PATH) {
      return (
        <InstructorCreateCoursePage
          onBack={() => goBack(instructorBackTarget(search, INSTRUCTOR_COURSES_PATH))}
          onCreated={(created) => replace(instructorShareCoursePath(created.id))}
        />
      )
    }

    const deckCourseId = matchInstructorDeckPath(pathname)
    if (deckCourseId) {
      return <InstructorSessionPage key={`${deckCourseId}:${search}`} courseId={deckCourseId} onNavigate={navigate} />
    }

    const timeSlotRoute = matchInstructorTimeSlotPath(pathname)
    if (timeSlotRoute) {
      return (
        <InstructorTimeSlotPage
          key={`${timeSlotRoute.courseId}-${timeSlotRoute.slotStart}`}
          courseId={timeSlotRoute.courseId}
          slotStart={timeSlotRoute.slotStart}
          onNavigate={navigate}
        />
      )
    }

    const courseDetailId = matchInstructorCourseDetailPath(pathname)
    if (courseDetailId) {
      return (
        <CourseDetail
          key={courseDetailId}
          courseId={courseDetailId}
          onBack={() => goBack(courseDetailBackPath(search, courseDetailId))}
          onNavigate={navigate}
        />
      )
    }

    if (matchInstructorManageCoursePath(pathname) || /^\/instructor\/courses\/[^/]+\/(?:slots|share)\/?$/.test(pathname)) {
      return <RouteLoadingShell pathname={pathname} onNavigate={navigate} />
    }

    const editCourseMatch = pathname.match(/^\/instructor\/courses\/([^/]+)\/edit\/?$/)
    if (editCourseMatch?.[1]) {
      return (
        <InstructorEditCoursePage
          key={editCourseMatch[1]}
          courseId={editCourseMatch[1]}
          onBack={() => {
            const params = new URLSearchParams(search)
            const from = params.get('from')
            if (from === 'payments') return goBack(INSTRUCTOR_PAYMENTS_PATH)
            return goBack(
              instructorCourseDetailPath(editCourseMatch[1], {
                from: from === 'courses' || from === 'swimmers' ? from : undefined,
                date: params.get('date') ?? undefined,
                tab: 'schedule',
              }),
            )
          }}
        />
      )
    }

    if (pathname === INSTRUCTOR_PROGRESS_LOG_PATH) {
      return <InstructorProgressLogPage key={search} />
    }

    if (pathname === INSTRUCTOR_COURSES_PATH) {
      return (
        <InstructorCoursesPage
          onNavigate={navigate}
          onNewCourse={() => navigate(INSTRUCTOR_CREATE_COURSE_PATH)}
        />
      )
    }

    if (pathname === LEGACY_INSTRUCTOR_ROSTER_PATH || pathname === INSTRUCTOR_FORMS_PATH) {
      return <RouteLoadingShell pathname={pathname} onNavigate={navigate} />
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

    if (pathname === INSTRUCTOR_FORM_NEW_PATH) {
      const courseId = new URLSearchParams(search).get('courseId')?.trim()
      const returnPath = courseId ? instructorCourseDetailPath(courseId, { tab: 'forms' }) : INSTRUCTOR_COURSES_PATH
      return (
        <InstructorFormBuilderPage
          templateId={null}
          onBack={() => goBack(returnPath)}
          onSaved={() => goBack(returnPath)}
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
      const courseId = new URLSearchParams(search).get('courseId')?.trim()
      const returnPath = courseId ? instructorCourseDetailPath(courseId, { tab: 'forms' }) : INSTRUCTOR_COURSES_PATH
      return (
        <InstructorFormBuilderPage
          key={editFormMatch[1]}
          templateId={editFormMatch[1]}
          onBack={() => goBack(returnPath)}
          onSaved={() => goBack(returnPath)}
        />
      )
    }

    return (
      <InstructorAgendaPage
        key={user?.id}
        onNavigate={navigate}
        onNewCourse={() => navigate(`${INSTRUCTOR_CREATE_COURSE_PATH}?from=${encodeURIComponent(INSTRUCTOR_HOME_PATH)}`)}
      />
    )
  }

  if (pathname === PARENT_DISCOVER_PATH) return <RouteLoadingShell pathname={PARENT_ENROLL_PATH} onNavigate={navigate} />
  const parentRoute = parseParentRoute(pathname)

  if (pathname === PARENT_WAITLIST_PATH) {
    const teacher = waitlistInstructor(search)
    return teacher ? <FamilyOpeningPreferences key={teacher + user?.id} teacher={teacher} />
      : <ParentWaitlistsPage key={user?.id} onNavigate={navigate} />
  }
  if (pathname===BOOKING_REVIEW_PATH) return <BookingReviewPage key={search}/>
  if (pathname === PARENT_SESSION_PATH) return <ParentSessionPage key={search} />
  if (pathname === PARENT_SCHEDULE_PATH) return <ParentSchedulePage key={user?.id} />
  if (pathname===PARENT_BOOKINGS_PATH) return <ParentBookingsPage onNavigate={navigate} />

  const parentBilling = matchBillingEnrollmentPath(pathname, false)
  if (parentBilling) return parentBilling.view === 'documents' ? <PaymentDocumentsPage key={parentBilling.id} id={parentBilling.id} /> : <StudentBillingPage key={parentBilling.id} id={parentBilling.id} />
  if (pathname === PARENT_PAYMENTS_PATH || pathname === PARENT_PAYMENT_CHECKOUT_PATH) {
    return <ParentPaymentsPage />
  }

  if (parentRoute.kind === 'enroll') {
    const returnPath = parentBackTarget(search, PARENT_SWIMMERS_PATH)
    return (
      <EnrollChild
        onBack={() => goBack(returnPath)}
        onFinished={() => {
          clearStoredPendingInviteCode()
          setHomeRefreshKey((key) => key + 1)
          goBack(returnPath)
        }}
      />
    )
  }

  if (parentRoute.kind === 'createSwimmer') {
    const returnPath = parentBackTarget(search, PARENT_SWIMMERS_PATH)
    return (
      <CreateSwimmerPage
        onSignOut={handleSignOut}
        onBack={() => goBack(returnPath)}
        onCreated={(childId) => {
          setHomeRefreshKey((key) => key + 1)
          replace(parentSwimmerPath(childId, { from: returnPath }))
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

  if (parentRoute.kind === 'documents') {
    return <ParentDocumentHistoryPage key={parentRoute.childId} childId={parentRoute.childId} onNavigate={navigate} />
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
    const courseId = new URLSearchParams(search).get('courseId')
    const returnPath =
      parentRoute.kind === 'buds'
        ? PARENT_HOME_PATH
        : parentRoute.kind === 'waiver' && courseId
          ? parentSwimmerCoursePath(parentRoute.childId, courseId)
          : parentSwimmerPath(parentRoute.childId)
    return (
      <ParentQuestionnairePage
        key={`${parentRoute.kind}-${parentRoute.childId}`}
        childId={parentRoute.childId}
        onBack={() => goBack(returnPath)}
        onFinished={() => {
          markQuestionnaireSigned(parentRoute.kind === 'buds' ? 'check-in' : 'form')
          setHomeRefreshKey((key) => key + 1)
          if (parentRoute.kind === 'buds') replace(returnPath)
          else goBack(returnPath)
        }}
      />
    )
  }

  if (parentRoute.kind === 'account') {
    return <ParentAccountPage onNavigate={navigate} onSignOut={handleSignOut} />
  }

  if (parentRoute.kind === 'swimmerCourse') {
    return (
      <ParentCourseDetail
        key={`${parentRoute.childId}:${parentRoute.courseId}`}
        childId={parentRoute.childId}
        courseId={parentRoute.courseId}
        onBack={() => goBack(parentBackTarget(search, PARENT_COURSES_PATH))}
        onNavigate={navigate}
      />
    )
  }

  if (parentRoute.kind === 'courses') {
    return <ParentCoursesPage key={homeRefreshKey} onNavigate={navigate} />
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
