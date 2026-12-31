import * as paths from './appNavigation'

export interface BreadcrumbLink {
  label: string
  href: string
}

interface BreadcrumbContext {
  pathname: string
  search: string
  instructor: boolean
  activeSection?: BreadcrumbLink
}

/** Build the path from the workspace hierarchy so shared links have the same trail. */
export function appBreadcrumbParents({ pathname, search, instructor, activeSection }: BreadcrumbContext): BreadcrumbLink[] {
  const path = pathname.replace(/\/$/, '') || '/'
  const query = new URLSearchParams(search)
  const account = { label: 'Account', href: instructor ? paths.INSTRUCTOR_ACCOUNT_PATH : paths.PARENT_ACCOUNT_PATH }
  const settings = { label: 'Settings', href: paths.SETTINGS_PATH }
  const courseSection = { label: 'Courses', href: instructor ? paths.INSTRUCTOR_COURSES_PATH : paths.PARENT_COURSES_PATH }
  const root = activeSection && activeSection.href !== path ? [activeSection] : []

  if (path === paths.SETTINGS_PATH) {
    const tab = query.get('tab')
    const isDetail = tab === 'notifications' || (instructor && (tab === 'business' || tab === 'teaching'))
    return isDetail ? [account, settings] : [account]
  }
  if (path === paths.NOTIFICATIONS_PATH) return [account]

  const billing = paths.matchBillingEnrollmentPath(path, instructor)
  if (billing && billing.view !== 'pricing') {
    return [...root, { label: 'Student pricing & payments', href: paths.billingEnrollmentPath(billing.id, instructor) }]
  }

  if (!instructor) {
    const route = paths.parseParentRoute(path)
    if (path === paths.PARENT_SESSION_PATH || path === paths.PARENT_SCHEDULE_PATH) return [courseSection, { label: 'My bookings', href: paths.PARENT_BOOKINGS_PATH }]
    if (path === paths.BOOKING_REVIEW_PATH) return [courseSection, { label: 'Find a course', href: paths.PARENT_ENROLL_PATH }]
    if (path === paths.PARENT_WAITLIST_PATH && paths.waitlistInstructor(search)) {
      return [courseSection, { label: 'My waitlists', href: paths.PARENT_WAITLIST_PATH }]
    }
    if (route.kind === 'swimmerCourse' || route.kind === 'enroll') return [courseSection]
    if (route.kind === 'edit' || route.kind === 'documents' || route.kind === 'activity' || route.kind === 'waiver' || route.kind === 'questionnaire' || route.kind === 'buds') {
      return [...root, { label: 'Student details', href: paths.parentSwimmerPath(route.childId) }]
    }
    return root
  }

  if (path === paths.INSTRUCTOR_BRANDING_PATH || path === paths.INSTRUCTOR_PUBLIC_PAGE_PATH) {
    return [account, settings, { label: 'Business presence', href: paths.BUSINESS_SETTINGS_PATH }]
  }
  if (path === paths.INSTRUCTOR_LOCATIONS_PATH || path === paths.INSTRUCTOR_COURSE_TYPES_PATH) {
    return [account, settings, { label: 'Teaching setup', href: paths.TEACHING_SETTINGS_PATH }]
  }

  const messages = paths.matchInstructorMessagesPath(path)
  if (messages && messages !== 'history') return [...root, { label: 'Messages', href: paths.INSTRUCTOR_MESSAGES_PATH }]
  const policyCourse = paths.matchInstructorCoursePolicyPath(path)
  if (policyCourse) return [courseSection, { label: 'Course details', href: paths.instructorCourseDetailPath(policyCourse, { from: 'courses' }) }]
  if (path === paths.INSTRUCTOR_PROGRESS_QUEUE_PATH) return [...root, { label: 'Log progress', href: paths.INSTRUCTOR_PROGRESS_LOG_PATH }]

  const courseDetail = paths.matchInstructorCourseDetailPath(path)
  if (courseDetail) return [courseSection]

  const slot = paths.matchInstructorTimeSlotPath(path)
  const courseTool = path.match(/^\/instructor\/courses\/([^/]+)\/(edit|waitlist)$/)
  const formCourse = path === paths.INSTRUCTOR_FORM_NEW_PATH || /^\/instructor\/forms\/[^/]+\/edit$/.test(path) ? query.get('courseId') : null
  const courseId = slot?.courseId ?? courseTool?.[1] ?? formCourse
  if (courseId) {
    return [
      courseSection,
      {
        label: slot ? 'Course schedule' : formCourse ? 'Course forms' : 'Course details',
        href: paths.instructorCourseDetailPath(courseId, { tab: slot ? 'schedule' : formCourse ? 'forms' : 'roster', from: 'courses' }),
      },
    ]
  }

  if (/^\/instructor\/forms\/submissions\/[^/]+$/.test(path) || path === paths.INSTRUCTOR_PROGRESS_LOG_PATH) {
    const target = path === paths.INSTRUCTOR_PROGRESS_LOG_PATH ? paths.instructorProgressLogReturnPath(search) : paths.submissionBackPath(search)
    const parentPath = target.split('?')[0]
    if (paths.matchInstructorDeckPath(parentPath)) return [...root, { label: 'Session roster', href: target }]
    if (paths.matchInstructorSwimmerPath(parentPath)) return [...root, { label: 'Student details', href: target }]
    if (paths.matchInstructorCourseDetailPath(parentPath)) return [courseSection, { label: 'Course forms', href: target }]
  }

  return root
}
