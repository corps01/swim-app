import {
  PARENT_HOME_PATH,
  PARENT_BOOKINGS_PATH,
  PARENT_WAITLIST_PATH,
  PARENT_COURSES_PATH,
  PARENT_SWIMMERS_PATH,
  PARENT_ACCOUNT_PATH,
  PARENT_PAYMENTS_PATH,
  INSTRUCTOR_HOME_PATH,
  INSTRUCTOR_SWIMMERS_PATH,
  INSTRUCTOR_ACCOUNT_PATH,
  INSTRUCTOR_PAYMENTS_PATH,
  INSTRUCTOR_COURSES_PATH,
} from '../../supabase/functions/_shared/notificationRoutes'
export * from '../../supabase/functions/_shared/notificationRoutes'
export const PASSWORD_PATH = '/account/password'
export const PASSWORD_RECOVERY_PATH = '/recover-password'
import { clockFromSlotParam, slotParamFromClock } from './courseSchedule'

export const INSTRUCTOR_OPENINGS_PATH = '/instructor/waitlist'
export function familyWaitlistPath(instructorId: string) {
  return PARENT_WAITLIST_PATH + '?' + new URLSearchParams({ instructor: instructorId })
}
export function waitlistInstructor(search: string) {
  const id = new URLSearchParams(search).get('instructor')
  return id && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) ? id : null
}

export const PARENT_DISCOVER_PATH = '/discover'
export const PARENT_CREATE_SWIMMER_PATH = '/swimmers/new'
export const BOOKING_REVIEW_PATH = '/bookings/review'

export function bookingReviewPath(course:string, rule:string, start:string, childId?:string|null) {
  const params = new URLSearchParams({course, rule, start})
  if(childId) params.set('childId',childId)
  return BOOKING_REVIEW_PATH+'?'+params
}

// ---- Dated Sessions, families, messages and business figures ----
/** Names one Session in a URL. Dates and times are where the weekly schedule first put it, so a moved Session keeps its link. */
export interface SessionLink { courseId: string; date: string; start: string; childId?: string }
function sessionParams(link: SessionLink) {
  return new URLSearchParams({ courseId: link.courseId, session: link.date, start: link.start.slice(0, 5), ...(link.childId ? { childId: link.childId } : {}) })
}
export function parseSessionLink(search: string): SessionLink | null {
  const query = new URLSearchParams(search), courseId = query.get('courseId'), date = query.get('session'), start = query.get('start')
  if (!courseId || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !start || !/^\d{2}:\d{2}$/.test(start)) return null
  return { courseId, date, start, childId: query.get('childId') ?? undefined }
}
/** One booked Session for a family: place, policy, entry details, cancel and change. */
export const PARENT_SESSION_PATH = '/bookings/session'
export const parentSessionPath = (link: SessionLink & { childId: string }) => `${PARENT_SESSION_PATH}?${sessionParams(link)}`
/** Find and request times. With a Session link it reschedules that Session. With `day` it changes a weekly time. */
export const PARENT_SCHEDULE_PATH = '/bookings/schedule'
export function parentSchedulePath(options: { courseId?: string; childId?: string; kind?: 'one_time' | 'block' | 'weekly' | 'reschedule'; session?: { date: string; start: string }; day?: number; start?: string } = {}) {
  const query = new URLSearchParams()
  if (options.kind) query.set('kind', options.kind)
  if (options.childId) query.set('childId', options.childId)
  if (options.courseId) query.set('courseId', options.courseId)
  if (options.session) { query.set('session', options.session.date); query.set('start', options.session.start.slice(0, 5)) }
  if (options.day) query.set('day', String(options.day))
  if (options.start) query.set('start', options.start.slice(0, 5))
  return query.size ? `${PARENT_SCHEDULE_PATH}?${query}` : PARENT_SCHEDULE_PATH
}
/** Anyone can open this. It shows only what the instructor made public. */
export const publicSessionPath = (link: SessionLink) => `/sessions/${link.courseId}/${link.date}/${link.start.slice(0, 5).replace(':', '')}`
export function matchPublicSessionPath(pathname: string): SessionLink | null {
  const m = pathname.match(/^\/sessions\/([a-f0-9-]{36})\/(\d{4}-\d{2}-\d{2})\/(\d{2})(\d{2})\/?$/i)
  return m ? { courseId: m[1], date: m[2], start: `${m[3]}:${m[4]}` } : null
}
export const INSTRUCTOR_REQUESTS_PATH = '/instructor/requests'
export const instructorRequestsPath = (options: { view?: 'pending' | 'history'; request?: string } = {}) => {
  const query = new URLSearchParams(options as Record<string, string>)
  return query.size ? `${INSTRUCTOR_REQUESTS_PATH}?${query}` : INSTRUCTOR_REQUESTS_PATH
}
/** Review screen for booking a student, moving one student, or moving one Session. `to*` prefill a drag result. */
export const INSTRUCTOR_SCHEDULE_CHANGE_PATH = '/instructor/schedule/change'
export function instructorScheduleChangePath(options: { mode: 'book' | 'student' | 'session'; courseId?: string; session?: { date: string; start: string }; childId?: string; to?: { date?: string; start?: string; courseId?: string; locationId?: string }; returnTo?: string }) {
  const query = new URLSearchParams({ mode: options.mode })
  if (options.courseId) query.set('courseId', options.courseId)
  if (options.session) { query.set('session', options.session.date); query.set('start', options.session.start.slice(0, 5)) }
  if (options.childId) query.set('childId', options.childId)
  if (options.to?.date) query.set('toDate', options.to.date)
  if (options.to?.start) query.set('toStart', options.to.start.slice(0, 5))
  if (options.to?.courseId) query.set('toCourseId', options.to.courseId)
  if (options.to?.locationId) query.set('toLocationId', options.to.locationId)
  if (options.returnTo) query.set('returnTo', options.returnTo)
  return `${INSTRUCTOR_SCHEDULE_CHANGE_PATH}?${query}`
}
export type FamilyTab = 'overview' | 'sessions' | 'billing' | 'notes' | 'messages' | 'preview'
export const instructorFamilyPath = (parentId: string, tab: FamilyTab = 'overview') => `/instructor/families/${parentId}${tab === 'overview' ? '' : `/${tab}`}`
export function matchInstructorFamilyPath(pathname: string): { parentId: string; tab: FamilyTab } | null {
  const m = pathname.match(/^\/instructor\/families\/([^/]+)(?:\/(sessions|billing|notes|messages|preview))?\/?$/)
  return m ? { parentId: m[1], tab: (m[2] as FamilyTab) ?? 'overview' } : null
}
export type MessagesTab = 'history' | 'new' | 'templates' | 'reminders'
export const INSTRUCTOR_MESSAGES_PATH = '/instructor/messages'
export const instructorMessagesPath = (tab: MessagesTab = 'history') => tab === 'history' ? INSTRUCTOR_MESSAGES_PATH : `${INSTRUCTOR_MESSAGES_PATH}/${tab}`
export function matchInstructorMessagesPath(pathname: string): MessagesTab | null {
  const m = pathname.match(/^\/instructor\/messages(?:\/(new|templates|reminders))?\/?$/)
  return m ? (m[1] as MessagesTab) ?? 'history' : null
}
export const INSTRUCTOR_METRICS_PATH = '/instructor/business'
export const INSTRUCTOR_BILLING_REVIEWS_PATH = '/instructor/payments/reviews'
export const INSTRUCTOR_PROGRESS_QUEUE_PATH = '/instructor/progress/queue'
export const instructorCoursePolicyPath = (courseId: string) => `/instructor/courses/${courseId}/policy`
export const matchInstructorCoursePolicyPath = (pathname: string) => pathname.match(/^\/instructor\/courses\/([^/]+)\/policy\/?$/)?.[1] ?? null

export const SETTINGS_PATH = '/settings'
export const NOTIFICATION_SETTINGS_PATH = `${SETTINGS_PATH}?tab=notifications`
export const GENERAL_SETTINGS_PATH = `${SETTINGS_PATH}?tab=general`
export const BUSINESS_SETTINGS_PATH = `${SETTINGS_PATH}?tab=business`
export const TEACHING_SETTINGS_PATH = `${SETTINGS_PATH}?tab=teaching`
export const PAYMENT_SETTINGS_PATH = `${SETTINGS_PATH}?tab=payments`
export const PARENT_PAYMENT_CHECKOUT_PATH = '/payments/checkout'
export const DEMO_PARENT_PAYMENTS_PATH = '/demo/payments/parent'
export const DEMO_PARENT_PAYMENT_CHECKOUT_PATH = '/demo/payments/checkout'
export const PARENT_ENROLL_PATH = '/enroll'

export function instructorCourseWaitlistPath(courseId: string) { return `/instructor/courses/${encodeURIComponent(courseId)}/waitlist` }
export const INSTRUCTOR_SWIMMERS_COURSE_ID_PARAM = 'courseId'

/** Old URL; redirect to swimmers in App routing. */
export const LEGACY_INSTRUCTOR_ROSTER_PATH = '/instructor/roster'

export function instructorSwimmersPath(courseId?: string): string {
  if (!courseId?.trim()) return INSTRUCTOR_SWIMMERS_PATH
  const params = new URLSearchParams({ [INSTRUCTOR_SWIMMERS_COURSE_ID_PARAM]: courseId.trim() })
  return `${INSTRUCTOR_SWIMMERS_PATH}?${params.toString()}`
}

export function parseInstructorSwimmersCourseId(search: string): string | null {
  const value = new URLSearchParams(search).get(INSTRUCTOR_SWIMMERS_COURSE_ID_PARAM)?.trim()
  return value || null
}

export const INSTRUCTOR_PAYMENT_REPORTS_PATH = '/instructor/payments/reports'
export const INSTRUCTOR_PAYMENT_SETTINGS_PATH = '/instructor/payments/settings'
export const INSTRUCTOR_PAYMENT_PROVIDERS_PATH = '/instructor/payments/providers'
export const INSTRUCTOR_CREATE_COURSE_PATH = '/instructor/courses/new'
export const INSTRUCTOR_FORMS_PATH = '/instructor/forms'
export const INSTRUCTOR_FORM_NEW_PATH = '/instructor/forms/new'

export type PaymentProviderSetupId = 'paypal' | 'stripe' | 'square'

export function instructorPaymentProviderPath(provider: PaymentProviderSetupId): string {
  return `${INSTRUCTOR_PAYMENT_PROVIDERS_PATH}?provider=${encodeURIComponent(provider)}`
}

export function instructorPaymentReportsPath(options?: { childId?: string; studentName?: string; courseName?: string }): string {
  const params = new URLSearchParams()
  if (options?.childId?.trim()) params.set('student', options.childId.trim())
  if (options?.studentName?.trim()) params.set('studentName', options.studentName.trim())
  if (options?.courseName?.trim()) params.set('courseName', options.courseName.trim())
  const query = params.toString()
  return `${INSTRUCTOR_PAYMENT_REPORTS_PATH}${query ? `?${query}` : ''}`
}

export function parentPaymentCheckoutPath(recordId: string, demo = false): string {
  const params = new URLSearchParams({ record: recordId })
  return `${demo ? DEMO_PARENT_PAYMENT_CHECKOUT_PATH : PARENT_PAYMENT_CHECKOUT_PATH}?${params.toString()}`
}

export function instructorEditFormPath(templateId: string): string {
  return `/instructor/forms/${templateId}/edit`
}

export function instructorCourseFormPath(courseId: string, templateId?: string): string {
  const query = new URLSearchParams({ courseId })
  return `${templateId ? instructorEditFormPath(templateId) : INSTRUCTOR_FORM_NEW_PATH}?${query.toString()}`
}

export function instructorSubmissionPath(
  submissionId: string,
  origin?:
    | { from: 'deck'; courseId: string; date?: string | null; returnTo?: string }
    | { from: 'swimmers'; courseId?: string | null }
    | { from: 'student'; childId: string }
    | { from: 'course'; courseId: string; date?: string | null },
): string {
  const params = new URLSearchParams()
  if (origin?.from === 'deck') {
    params.set('from', 'deck')
    params.set('courseId', origin.courseId)
    if (origin.returnTo) params.set('returnTo', origin.returnTo)
    if (origin.date?.trim()) params.set('date', origin.date.trim())
  } else if (origin?.from === 'swimmers') {
    params.set('from', 'swimmers')
    if (origin.courseId?.trim()) params.set('courseId', origin.courseId.trim())
  } else if (origin?.from === 'student') {
    params.set('from', 'student')
    params.set('childId', origin.childId)
  } else if (origin?.from === 'course') {
    params.set('from', 'course')
    params.set('courseId', origin.courseId)
    if (origin.date?.trim()) params.set('date', origin.date.trim())
  }
  const query = params.toString()
  return `/instructor/forms/submissions/${submissionId}${query ? `?${query}` : ''}`
}

export function submissionBackPath(search: string): string {
  const params = new URLSearchParams(search)
  const returnTo = params.get('returnTo')
  if (returnTo && isKnownInstructorPath(returnTo.split('?')[0])) return returnTo
  const from = params.get('from')
  const courseId = params.get('courseId')?.trim()
  const childId = params.get('childId')?.trim()
  const date = params.get('date')?.trim()
  if (from === 'deck' && courseId) return instructorSessionPath(courseId, date || undefined)
  if (from === 'course' && courseId) return instructorCourseDetailPath(courseId, { date: date || undefined, tab: 'forms' })
  if (from === 'student' && childId) return instructorSwimmerPath(childId, { tab: 'waivers' })
  if (from === 'swimmers' && courseId) return instructorSwimmersPath(courseId)
  return INSTRUCTOR_SWIMMERS_PATH
}

export type InstructorStudentTab = 'activity' | 'buds' | 'waivers'

const INSTRUCTOR_SWIMMER_PATTERN = /^\/instructor\/swimmers\/([^/]+)(?:\/(activity|buds|waivers))?\/?$/

/** Each swimmer workspace tab has its own path: `/instructor/swimmers/:childId/(activity|buds|waivers)`. */
export function instructorSwimmerPath(
  childId: string,
  options?: { tab?: InstructorStudentTab; from?: string },
): string {
  const params = new URLSearchParams()
  if (options?.from?.trim()) params.set('from', options.from.trim())
  const query = params.toString()
  return `/instructor/swimmers/${childId}/${options?.tab ?? 'activity'}${query ? `?${query}` : ''}`
}

/** `tab` is null for the bare `/instructor/swimmers/:childId` path, which redirects to a tab. */
export function matchInstructorSwimmerPath(
  pathname: string,
): { childId: string; tab: InstructorStudentTab | null } | null {
  const match = INSTRUCTOR_SWIMMER_PATTERN.exec(pathname)
  if (!match?.[1]) return null
  return { childId: match[1], tab: (match[2] as InstructorStudentTab | undefined) ?? null }
}

/** Swimmer links from before tabs had paths used `?tab=health|waivers`. */
export function legacyInstructorSwimmerTab(search: string): InstructorStudentTab | null {
  const tab = new URLSearchParams(search).get('tab')
  if (tab === 'health') return 'buds'
  if (tab === 'activity' || tab === 'waivers') return tab
  return null
}

const LEGACY_COURSE_DETAIL_PATTERN = /^\/courses\/([^/]+)\/?$/
const INSTRUCTOR_COURSE_DETAIL_PATTERN = /^\/instructor\/courses\/([^/]+)\/?$/
const INSTRUCTOR_DECK_PATTERN = /^\/instructor\/deck\/([^/]+)\/?$/

/** Course management lives at `/instructor/courses/:courseId`. Live deck is `/instructor/deck/:courseId`. */
export type CourseDetailTab = 'roster' | 'schedule' | 'forms' | 'share'

export function parseCourseDetailTab(search: string): CourseDetailTab {
  const tab = new URLSearchParams(search).get('tab')
  if (tab === 'schedule' || tab === 'forms' || tab === 'share' || tab === 'roster') return tab
  return 'roster'
}

export function instructorCourseDetailPath(
  courseId: string,
  options?: { date?: string; from?: 'courses' | 'swimmers' | 'deck'; tab?: CourseDetailTab; returnTo?: string; childId?: string },
): string {
  const params = new URLSearchParams()
  if (options?.date?.trim()) params.set('date', options.date.trim())
  if (options?.from) params.set('from', options.from)
  if (options?.tab && options.tab !== 'roster') params.set('tab', options.tab)
  if (options?.returnTo) params.set('returnTo', options.returnTo)
  if (options?.childId) params.set('child', options.childId)
  const query = params.toString()
  return `/instructor/courses/${courseId}${query ? `?${query}` : ''}`
}

export function matchLegacyCourseDetailPath(pathname: string): string | null {
  return pathname.match(LEGACY_COURSE_DETAIL_PATTERN)?.[1] ?? null
}

export function courseDetailOrigin(search: string): 'courses' | 'swimmers' | 'today' | 'deck' {
  const from = new URLSearchParams(search).get('from')
  if (from === 'courses' || from === 'swimmers' || from === 'deck') return from
  return 'today'
}

export function courseDetailCameFromCourses(search: string): boolean {
  return courseDetailOrigin(search) === 'courses'
}

export function courseDetailBackPath(search: string, courseId?: string | null): string {
  const returnTo = new URLSearchParams(search).get('returnTo')
  if (returnTo && isKnownInstructorPath(returnTo.split('?')[0])) return returnTo
  const origin = courseDetailOrigin(search)
  const date = new URLSearchParams(search).get('date')?.trim()
  if (origin === 'deck' && courseId) return instructorSessionPath(courseId, date || undefined)
  if (origin === 'courses') return INSTRUCTOR_COURSES_PATH
  if (origin === 'swimmers') return INSTRUCTOR_SWIMMERS_PATH
  return date ? `${INSTRUCTOR_HOME_PATH}?date=${date}` : INSTRUCTOR_HOME_PATH
}

export function matchInstructorCourseDetailPath(pathname: string): string | null {
  if (pathname === INSTRUCTOR_CREATE_COURSE_PATH) return null
  if (/\/(?:edit|share|slots|manage|policy)\/?$/.test(pathname)) return null
  return pathname.match(INSTRUCTOR_COURSE_DETAIL_PATTERN)?.[1] ?? null
}

export function matchInstructorDeckPath(pathname: string): string | null {
  return pathname.match(INSTRUCTOR_DECK_PATTERN)?.[1] ?? null
}

export function instructorEditCoursePath(
  courseId: string,
  options?: { date?: string; from?: 'courses' | 'today' | 'swimmers' | 'payments'; tab?: 'schedule' | 'enrollment' | 'payment' },
): string {
  const params = new URLSearchParams()
  if (options?.date?.trim()) params.set('date', options.date.trim())
  if (options?.from) params.set('from', options.from)
  if (options?.tab) params.set('tab', options.tab)
  const query = params.toString()
  return `/instructor/courses/${courseId}/edit${query ? `?${query}` : ''}`
}

export function instructorShareCoursePath(courseId: string): string {
  return instructorCourseDetailPath(courseId, { tab: 'share', from: 'courses' })
}

const INSTRUCTOR_MANAGE_COURSE_PATTERN = /^\/instructor\/courses\/([^/]+)\/manage\/?$/

/** Roster, schedule, forms, and share tools for one course (query tab on course detail). */
export function instructorManageCoursePath(courseId: string): string {
  return instructorCourseDetailPath(courseId, { tab: 'roster', from: 'courses' })
}

export function matchInstructorManageCoursePath(pathname: string): string | null {
  return pathname.match(INSTRUCTOR_MANAGE_COURSE_PATTERN)?.[1] ?? null
}

/** List of a course's session time slots (opens Schedule tab on course detail). */
export function instructorCourseSlotsPath(courseId: string): string {
  return instructorCourseDetailPath(courseId, { tab: 'schedule', from: 'courses' })
}

export function matchInstructorCourseSlotsPath(pathname: string): string | null {
  return pathname.match(/^\/instructor\/courses\/([^/]+)\/slots\/?$/)?.[1] ?? null
}

const INSTRUCTOR_TIME_SLOT_PATTERN = /^\/instructor\/courses\/([^/]+)\/slots\/(\d{4})\/?$/

/** One time slot (start time across the course's weekdays): `/instructor/courses/:id/slots/1600`. */
export function instructorTimeSlotPath(courseId: string, slotStart: string, options?: { day?: number; from?: string; date?: string; childId?: string; sessionStart?: string }): string {
  const params = new URLSearchParams()
  if (options?.sessionStart) params.set('sessionStart', options.sessionStart)
  if (options?.day && options.day >= 1 && options.day <= 7) params.set('day', String(options.day))
  if (options?.from) params.set('from', options.from)
  if (options?.date) params.set('date', options.date)
  if (options?.childId) params.set('child', options.childId)
  return `/instructor/courses/${courseId}/slots/${slotParamFromClock(slotStart)}${params.size ? `?${params}` : ''}`
}

export function matchInstructorTimeSlotPath(pathname: string): { courseId: string; slotStart: string } | null {
  const match = INSTRUCTOR_TIME_SLOT_PATTERN.exec(pathname)
  const slotStart = clockFromSlotParam(match?.[2])
  if (!match?.[1] || !slotStart) return null
  return { courseId: match[1], slotStart }
}

export function instructorSessionPath(courseId: string, agendaDate?: string, options?: { slotStart?: string; from?: string }): string {
  const params = new URLSearchParams()
  if (agendaDate?.trim()) params.set('date', agendaDate.trim())
  if (options?.slotStart) params.set('slot', slotParamFromClock(options.slotStart))
  if (options?.from) params.set('from', options.from)
  return `/instructor/deck/${courseId}${params.size ? `?${params}` : ''}`
}

export function instructorCalendarPath(options: { date: string; view?: 'day' | 'week' | 'month'; courseId?: string; location?: string; availableOnly?: boolean }): string {
  const params = new URLSearchParams({ date: options.date, view: options.view ?? 'day' })
  if (options.courseId) params.set('course', options.courseId)
  if (options.location) params.set('location', options.location)
  if (options.availableOnly) params.set('available', '1')
  return `${INSTRUCTOR_HOME_PATH}?${params}`
}

export const INSTRUCTOR_PROGRESS_LOG_PATH = '/instructor/progress/log'

export function instructorProgressLogPath(options: {
  childId: string
  courseId?: string | null
  date?: string | null
  from?: 'swimmers' | 'student'
  returnTo?: string
}): string {
  const params = new URLSearchParams({ childId: options.childId.trim() })
  if (options.returnTo) params.set('returnTo', options.returnTo)
  if (options.courseId?.trim()) params.set('courseId', options.courseId.trim())
  if (options.date?.trim()) params.set('date', options.date.trim())
  if (options.from === 'swimmers' || options.from === 'student') params.set('from', options.from)
  return `${INSTRUCTOR_PROGRESS_LOG_PATH}?${params.toString()}`
}

export function parseInstructorProgressLogSearch(search: string): {
  childId: string | null
  courseId: string | null
  date: string | null
  from: 'swimmers' | 'student' | 'deck'
} {
  const params = new URLSearchParams(search)
  const rawFrom = params.get('from')?.trim()
  const from = rawFrom === 'swimmers' || rawFrom === 'student' ? rawFrom : 'deck'
  return {
    childId: params.get('childId')?.trim() || null,
    courseId: params.get('courseId')?.trim() || null,
    date: params.get('date')?.trim() || null,
    from,
  }
}

/** Where the progress log should return: swimmers list or deck mode. */
export function instructorProgressLogReturnPath(search: string): string {
  const returnTo = new URLSearchParams(search).get('returnTo')
  if (returnTo && isKnownInstructorPath(returnTo.split('?')[0])) return returnTo
  const { childId, courseId, date, from } = parseInstructorProgressLogSearch(search)
  if (from === 'student' && childId) return instructorSwimmerPath(childId, { tab: 'activity' })
  if (from === 'swimmers') {
    return courseId ? instructorSwimmersPath(courseId) : INSTRUCTOR_SWIMMERS_PATH
  }
  if (courseId) return instructorSessionPath(courseId, date ?? undefined)
  return INSTRUCTOR_SWIMMERS_PATH
}

export function isKnownInstructorPath(pathname: string): boolean {
  if (
    pathname === NOTIFICATIONS_PATH ||
    pathname === SETTINGS_PATH ||
    pathname === INSTRUCTOR_HOME_PATH ||
    pathname === INSTRUCTOR_COURSES_PATH ||
    pathname === INSTRUCTOR_CREATE_COURSE_PATH ||
    pathname === INSTRUCTOR_SWIMMERS_PATH ||
    pathname === LEGACY_INSTRUCTOR_ROSTER_PATH ||
    pathname === INSTRUCTOR_ACCOUNT_PATH ||
    pathname === INSTRUCTOR_PAYMENTS_PATH ||
    pathname === INSTRUCTOR_PAYMENT_REPORTS_PATH ||
    pathname === INSTRUCTOR_PAYMENT_SETTINGS_PATH ||
    pathname === INSTRUCTOR_PAYMENT_PROVIDERS_PATH ||
    pathname === INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH ||
    pathname === INSTRUCTOR_OPENINGS_PATH ||
    pathname === INSTRUCTOR_REQUESTS_PATH ||
    pathname === INSTRUCTOR_SCHEDULE_CHANGE_PATH ||
    pathname === INSTRUCTOR_METRICS_PATH ||
    pathname === INSTRUCTOR_BILLING_REVIEWS_PATH ||
    pathname === INSTRUCTOR_PROGRESS_QUEUE_PATH ||
    pathname === INSTRUCTOR_PUBLIC_PAGE_PATH ||
    pathname === INSTRUCTOR_BRANDING_PATH ||
    pathname === INSTRUCTOR_LOCATIONS_PATH ||
    pathname === INSTRUCTOR_COURSE_TYPES_PATH ||
    pathname === INSTRUCTOR_PROGRESS_LOG_PATH ||
    pathname === INSTRUCTOR_FORMS_PATH ||
    pathname === INSTRUCTOR_FORM_NEW_PATH
  ) {
    return true
  }
  return (
    Boolean(matchBillingEnrollmentPath(pathname, true)) ||
    Boolean(matchInstructorFamilyPath(pathname) ?? matchInstructorMessagesPath(pathname) ?? matchInstructorCoursePolicyPath(pathname)) ||
    INSTRUCTOR_DECK_PATTERN.test(pathname) ||
    /^\/instructor\/courses\/[^/]+\/edit\/?$/.test(pathname) ||
    /^\/instructor\/courses\/[^/]+\/waitlist\/?$/.test(pathname) ||
    /^\/instructor\/courses\/[^/]+\/share\/?$/.test(pathname) ||
    INSTRUCTOR_MANAGE_COURSE_PATTERN.test(pathname) ||
    Boolean(matchInstructorTimeSlotPath(pathname)) ||
    /^\/instructor\/courses\/[^/]+\/slots\/?$/.test(pathname) ||
    /^\/instructor\/courses\/[^/]+\/?$/.test(pathname) ||
    /^\/instructor\/forms\/[^/]+\/edit\/?$/.test(pathname) ||
    /^\/instructor\/forms\/submissions\/[^/]+\/?$/.test(pathname) ||
    INSTRUCTOR_SWIMMER_PATTERN.test(pathname)
  )
}

export function isKnownParentPath(pathname: string): boolean {
  if (
    pathname === PARENT_HOME_PATH ||
    pathname === PARENT_DISCOVER_PATH ||
    pathname === PARENT_SWIMMERS_PATH ||
    pathname === PARENT_CREATE_SWIMMER_PATH ||
    pathname === PARENT_COURSES_PATH ||
    pathname === PARENT_WAITLIST_PATH ||
    pathname === PARENT_BOOKINGS_PATH ||
    pathname === BOOKING_REVIEW_PATH ||
    pathname === PARENT_SESSION_PATH ||
    pathname === PARENT_SCHEDULE_PATH ||
    pathname === NOTIFICATIONS_PATH ||
    pathname === SETTINGS_PATH ||
    pathname === PARENT_ACCOUNT_PATH ||
    pathname === PARENT_PAYMENTS_PATH ||
    pathname === PARENT_PAYMENT_CHECKOUT_PATH ||
    pathname === PARENT_ENROLL_PATH
  ) {
    return true
  }
  return (
    Boolean(matchBillingEnrollmentPath(pathname, false)) ||
    /^\/swimmers\/[^/]+\/documents\/?$/.test(pathname) ||
    /^\/swimmers\/[^/]+\/edit\/?$/.test(pathname) ||
    /^\/swimmers\/[^/]+\/activity\/?$/.test(pathname) ||
    /^\/swimmers\/[^/]+\/?$/.test(pathname) ||
    /^\/swimmers\/[^/]+\/buds\/?$/.test(pathname) ||
    /^\/swimmers\/[^/]+\/questionnaire\/?$/.test(pathname) ||
    /^\/swimmers\/[^/]+\/courses\/[^/]+\/?$/.test(pathname) ||
    /^\/swimmers\/[^/]+\/waiver\/[^/]+\/?$/.test(pathname)
  )
}

export function parentDocumentHistoryPath(childId: string): string {
  return `/swimmers/${childId}/documents`
}

export function parentEditSwimmerPath(childId: string): string {
  return `/swimmers/${childId}/edit`
}

export function parentCreateSwimmerPath(from?: string): string {
  const query = from?.trim() ? `?${new URLSearchParams({ from: from.trim() }).toString()}` : ''
  return `${PARENT_CREATE_SWIMMER_PATH}${query}`
}

export function parentSwimmerPath(childId: string, options?: { from?: string; tab?: 'activity' | 'courses' | 'waivers' }): string {
  const params = new URLSearchParams()
  if (options?.tab) params.set('tab', options.tab)
  if (options?.from?.trim()) params.set('from', options.from.trim())
  const query = params.toString()
  return `/swimmers/${childId}${query ? `?${query}` : ''}`
}

export function parentSwimmerCoursePath(childId: string, courseId: string, options?: { from?: string }): string {
  const params = new URLSearchParams()
  if (options?.from?.trim()) params.set('from', options.from.trim())
  const query = params.toString()
  return `/swimmers/${childId}/courses/${courseId}${query ? `?${query}` : ''}`
}

export function parentWaiverPath(childId: string, templateId: string, courseId: string): string {
  const params = new URLSearchParams({ courseId: courseId.trim() })
  return `/swimmers/${childId}/waiver/${templateId.trim()}?${params.toString()}`
}

/** Old activity URL. The app replaces it with `parentSwimmerPath`. */
export function parentSwimmerActivityPath(childId: string): string {
  return `/swimmers/${childId}/activity`
}

export function parentQuestionnairePath(childId: string, courseId: string, templateId: string): string {
  const params = new URLSearchParams({
    courseId: courseId.trim(),
    templateId: templateId.trim(),
  })
  return `/swimmers/${childId}/questionnaire?${params.toString()}`
}

/** Daily BUDS check-in. Enrollment questionnaires stay on `parentQuestionnairePath`. */
export function parentBudsPath(childId: string, courseId: string, templateId: string): string {
  const params = new URLSearchParams({
    courseId: courseId.trim(),
    templateId: templateId.trim(),
  })
  return `/swimmers/${childId}/buds?${params.toString()}`
}

export function parseParentQuestionnaireSearch(search: string): {
  courseId: string | null
  templateId: string | null
} {
  const params = new URLSearchParams(search)
  return {
    courseId: params.get('courseId')?.trim() || null,
    templateId: params.get('templateId')?.trim() || null,
  }
}

export const PARENT_FORM_SIGNED_PARAM = 'formSigned'

export function parentHomeSignedPath(): string {
  return `/?${PARENT_FORM_SIGNED_PARAM}=1`
}

export function parentEnrollPath(options?: { childId?: string; inviteCode?: string; from?: string; slot?: string; createAccount?: boolean; directorySearch?: string; directoryView?: 'map'; instructorId?: string; offering?: string; locationId?: string; session?: string }): string {
  const params = new URLSearchParams()
  if (options?.childId?.trim()) params.set('childId', options.childId.trim())
  if (options?.inviteCode?.trim()) params.set('invite', options.inviteCode.trim().toUpperCase())
  if (options?.slot) params.set('slot', options.slot.replace(':', '').slice(0, 4))
  if (options?.createAccount) params.set('auth', 'sign-up')
  if (options?.from?.trim()) params.set('from', options.from.trim())
  if (options?.directorySearch?.trim()) params.set('search', options.directorySearch.trim())
  if (options?.directoryView) params.set('view', options.directoryView)
  if (options?.instructorId?.trim()) params.set('instructor', options.instructorId.trim())
  if (options?.locationId) params.set('location', options.locationId)
  if (options?.session) params.set('session', options.session)
  if (options?.offering?.trim()) params.set('offering', options.offering.trim())
  const query = params.toString()
  return query ? `${PARENT_ENROLL_PATH}?${query}` : PARENT_ENROLL_PATH
}

export function parentBackTarget(search: string, fallback: string): string {
  const from = new URLSearchParams(search).get('from')?.trim() ?? ''
  const path = from.split('?')[0] ?? ''
  return path.startsWith('/') && isKnownParentPath(path) ? from : fallback
}

export function instructorBackTarget(search: string, fallback: string): string {
  const from = new URLSearchParams(search).get('from')?.trim() ?? ''
  const path = from.split('?')[0] ?? ''
  return path.startsWith('/') && isKnownInstructorPath(path) ? from : fallback
}

export type ParentRoute =
  | { kind: 'home' }
  | { kind: 'swimmers' }
  | { kind: 'courses' }
  | { kind: 'swimmerCourse'; childId: string; courseId: string }
  | { kind: 'waiver'; childId: string; templateId: string }
  | { kind: 'account' }
  | { kind: 'enroll' }
  | { kind: 'documents'; childId: string }
  | { kind: 'edit'; childId: string }
  | { kind: 'createSwimmer' }
  | { kind: 'activity'; childId: string }
  | { kind: 'swimmer'; childId: string }
  | { kind: 'buds'; childId: string }
  | { kind: 'questionnaire'; childId: string }

export function parseParentRoute(pathname: string): ParentRoute {
  if (pathname === PARENT_ACCOUNT_PATH) return { kind: 'account' }
  if (pathname === PARENT_ENROLL_PATH) return { kind: 'enroll' }
  if (pathname === PARENT_SWIMMERS_PATH) return { kind: 'swimmers' }
  if (pathname === PARENT_CREATE_SWIMMER_PATH) return { kind: 'createSwimmer' }
  if (pathname === PARENT_COURSES_PATH) return { kind: 'courses' }
  const swimmerCourseMatch = pathname.match(/^\/swimmers\/([^/]+)\/courses\/([^/]+)\/?$/)
  if (swimmerCourseMatch?.[1] && swimmerCourseMatch[2]) {
    return { kind: 'swimmerCourse', childId: swimmerCourseMatch[1], courseId: swimmerCourseMatch[2] }
  }
  const waiverMatch = pathname.match(/^\/swimmers\/([^/]+)\/waiver\/([^/]+)\/?$/)
  if (waiverMatch?.[1] && waiverMatch[2]) {
    return { kind: 'waiver', childId: waiverMatch[1], templateId: waiverMatch[2] }
  }
  const documentMatch = pathname.match(/^\/swimmers\/([^/]+)\/documents\/?$/)
  if (documentMatch?.[1]) return { kind: 'documents', childId: documentMatch[1] }
  const editMatch = pathname.match(/^\/swimmers\/([^/]+)\/edit\/?$/)
  if (editMatch?.[1]) return { kind: 'edit', childId: editMatch[1] }
  const activityMatch = pathname.match(/^\/swimmers\/([^/]+)\/activity\/?$/)
  if (activityMatch?.[1]) return { kind: 'activity', childId: activityMatch[1] }
  const budsMatch = pathname.match(/^\/swimmers\/([^/]+)\/buds\/?$/)
  if (budsMatch?.[1]) return { kind: 'buds', childId: budsMatch[1] }
  const questionnaireMatch = pathname.match(/^\/swimmers\/([^/]+)\/questionnaire\/?$/)
  if (questionnaireMatch?.[1]) return { kind: 'questionnaire', childId: questionnaireMatch[1] }
  const swimmerMatch = pathname.match(/^\/swimmers\/([^/]+)\/?$/)
  if (swimmerMatch?.[1]) return { kind: 'swimmer', childId: swimmerMatch[1] }
  return { kind: 'home' }
}

export type InstructorTab = 'agenda' | 'courses' | 'swimmers' | 'payments' | 'account'

export function instructorPathForTab(tab: InstructorTab): string {
  switch (tab) {
    case 'agenda':
      return INSTRUCTOR_HOME_PATH
    case 'courses':
      return INSTRUCTOR_COURSES_PATH
    case 'swimmers':
      return INSTRUCTOR_SWIMMERS_PATH
    case 'payments':
      return INSTRUCTOR_PAYMENTS_PATH
    case 'account':
      return INSTRUCTOR_ACCOUNT_PATH
  }
}

export const INSTRUCTOR_PUBLIC_PAGE_PATH = '/instructor/account/public-page'
export const INSTRUCTOR_BRANDING_PATH = '/instructor/account/branding'
export const INSTRUCTOR_LOCATIONS_PATH = '/instructor/account/locations'
export const INSTRUCTOR_COURSE_TYPES_PATH = '/instructor/account/course-types'

export function instructorLocationsPath(returnTo?: string): string {
  if (!returnTo) return INSTRUCTOR_LOCATIONS_PATH
  return `${INSTRUCTOR_LOCATIONS_PATH}?returnTo=${encodeURIComponent(returnTo)}`
}

export function instructorCourseTypesPath(returnTo?: string): string {
  if (!returnTo) return INSTRUCTOR_COURSE_TYPES_PATH
  return `${INSTRUCTOR_COURSE_TYPES_PATH}?returnTo=${encodeURIComponent(returnTo)}`
}

export function publicInstructorPath(instructorId: string): string {
  return `/learn/${encodeURIComponent(instructorId)}`
}

export function matchPublicInstructorPath(pathname: string): string | null {
  return pathname.match(/^\/learn\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i)?.[1] ?? null
}

/** Upgrade saved pre-Courses links, including nested back links and form parameters. */
export function canonicalCoursePath(pathname: string, search: string): string | null {
  const path = (pathname.replace(/\/+$/, '') || '/')
    .replace(/^\/classes(?=\/|$)/, '/courses')
    .replace(/^\/instructor\/classes(?=\/|$)/, '/instructor/courses')
    .replace(/^(\/swimmers\/[^/]+)\/classes(?=\/|$)/, '$1/courses')
  const params = new URLSearchParams(search)
  let changed = path !== pathname
  if (params.has('classId')) {
    if (!params.has('courseId')) params.set('courseId', params.get('classId') ?? '')
    params.delete('classId')
    changed = true
  }
  for (const key of ['from', 'tab']) {
    const value = params.get(key)
    if (value === 'class' || value === 'classes') {
      params.set(key, value === 'class' ? 'course' : 'courses')
      changed = true
    }
  }
  const from = params.get('from')
  if (from?.startsWith('/') && !from.startsWith('//')) {
    const question = from.indexOf('?')
    const fromPath = question < 0 ? from : from.slice(0, question)
    const fromSearch = question < 0 ? '' : from.slice(question)
    const canonicalFrom = canonicalCoursePath(fromPath, fromSearch)
    if (canonicalFrom) {
      params.set('from', canonicalFrom)
      changed = true
    }
  }
  if (!changed) return null
  const query = params.toString()
  return `${path}${query ? `?${query}` : ''}`
}

export const INSTRUCTOR_PAYMENT_DOCUMENT_SETTINGS_PATH = '/instructor/payments/documents/settings'
export function billingEnrollmentPath(id: string, instructor: boolean, view: 'pricing' | 'plan' | 'documents' = 'pricing', query?: { plan?: string; session?: string }) {
 const params = new URLSearchParams()
 if (query?.plan) params.set('plan',query.plan)
 if (query?.session) params.set('session',query.session)
 return `${instructor ? INSTRUCTOR_PAYMENTS_PATH : PARENT_PAYMENTS_PATH}/enrollments/${encodeURIComponent(id)}/${view}${params.size ? `?${params}` : ''}`
}
export function matchBillingEnrollmentPath(path: string, instructor: boolean): { id: string; view: 'pricing' | 'plan' | 'documents' } | null {
 const match = (instructor ? /^\/instructor\/payments\/enrollments\/([^/]+)\/(pricing|plan|documents)\/?$/ : /^\/payments\/enrollments\/([^/]+)\/(pricing|documents)\/?$/).exec(path)
 if (!match) return null
 try { return { id: decodeURIComponent(match[1]), view: match[2] as 'pricing' | 'plan' | 'documents' } } catch { return null }
}

export function bookingPaymentPath(bookingId:string) {
  return PARENT_PAYMENTS_PATH+'?booking='+encodeURIComponent(bookingId)
}

export const NOTIFICATIONS_PATH = '/notifications'
export function notificationsPath(filter = 'all', page = 1) {
  const params = new URLSearchParams()
  if (filter !== 'all') params.set('filter', filter)
  if (page > 1) params.set('page', String(page))
  return NOTIFICATIONS_PATH + (params.size ? '?' + params.toString() : '')
}
