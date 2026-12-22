import * as r from './notificationRoutes.ts'

export type Role = 'parent' | 'instructor'
type Category = 'bookings' | 'payments' | 'schedule' | 'account'
type Channel = 'in_app' | 'push' | 'email' | 'sms'
const routine: Channel[] = ['in_app','push']
const transactional: Channel[] = [...routine,'email']
const urgent: Channel[] = [...transactional,'sms']
const booking = {parent:r.PARENT_BOOKINGS_PATH,instructor:r.INSTRUCTOR_HOME_PATH}
const course = {parent:r.PARENT_COURSES_PATH,instructor:r.INSTRUCTOR_COURSES_PATH}
const waitlist = {...course,parent:r.PARENT_WAITLIST_PATH}
const payments = {parent:r.PARENT_PAYMENTS_PATH,instructor:r.INSTRUCTOR_PAYMENTS_PATH}
const agenda = {parent:r.PARENT_HOME_PATH,instructor:r.INSTRUCTOR_HOME_PATH}
const students = {parent:r.PARENT_SWIMMERS_PATH,instructor:r.INSTRUCTOR_SWIMMERS_PATH}
const account = {parent:r.PARENT_ACCOUNT_PATH,instructor:r.INSTRUCTOR_ACCOUNT_PATH}

function event(category: Category, routes: Partial<Record<Role,string>>, title: string,
  body: string, channels = routine, severity: 'info'|'action'|'warning' = 'info') {
  return {category,routes,title,body,channels,severity}
}
const parent = (routes: Record<Role,string>) => ({parent:routes.parent})
const instructor = (routes: Record<Role,string>) => ({instructor:routes.instructor})

// First seven names match the transactional writers in migrations 41–46.
export const events = {
  request: event('bookings',instructor(booking),'Booking request','Review the request in Calendar.',transactional,'action'),
  accepted: event('bookings',{...booking,parent:r.PARENT_PAYMENTS_PATH},'Booking approved','Review the approved enrollment.',transactional),
  closed: event('bookings',parent(booking),'Booking closed','Check your remaining booking options.',transactional),
  receipt: event('payments',parent(payments),'Payment received','Your receipt is available in Payments.',transactional),
  paid: event('payments',instructor(payments),'Payment captured','Open Payments for transaction details.',transactional),
  failed: event('payments',parent(payments),'Payment failed','Review the payment before retrying.',transactional,'warning'),
  refund: event('payments',payments,'Refund issued','See Payments for refund details.',transactional),
  enrollment_pending: event('bookings',course,'Enrollment requested','Review the pending enrollment.'),
  booking_confirmed: event('bookings',course,'Enrollment confirmed','Check the Course schedule.',transactional),
  booking_cancelled: event('bookings',course,'Enrollment ended','Check your current Courses.',transactional),
  instructor_opening: event('bookings',parent(waitlist),'A matching time is open','Review this opening. No place has been reserved.', ['in_app'], 'action'),
  waitlist_joined: event('bookings',waitlist,'Waitlist updated','Review the new waitlist entry.'),
  spot_offered: event('bookings',parent(waitlist),'A spot is available','Review the offer before it expires.',urgent,'action'),
  offer_expired: event('bookings',waitlist,'Offer expired','Review the Course waitlist.'),
  offer_accepted: event('bookings',instructor(waitlist),'Offer accepted','Review the updated roster.'),
  offer_declined: event('bookings',instructor(waitlist),'Offer declined','Review available spots.'),
  waitlist_removed: event('bookings',parent(waitlist),'Waitlist entry removed','Review your current waitlists.'),
  plan_changed: event('payments',parent(payments),'Payment plan updated','Review pricing and due dates.',transactional),
  invoice_issued: event('payments',parent(payments),'Invoice available','Review your Session invoice.',transactional),
  balance_due: event('payments',parent(payments),'Balance due soon','Check your upcoming Session payment.',urgent,'action'),
  overdue: event('payments',payments,'Payment overdue','Review the outstanding balance.',transactional,'warning'),
  record_updated: event('payments',parent(payments),'Payment record updated','Review the instructor record in Payments.'),
  document_ready: event('payments',parent(payments),'Billing document ready','Open Payments to view the document.'),
  seller_changed: event('payments',instructor(payments),'PayPal connection updated','Check the connection status.',transactional),
  course_changed: event('schedule',parent(course),'Course updated','Review the latest Course details.',transactional),
  course_cancelled: event('schedule',parent(course),'Course cancelled','Check your remaining Courses.',urgent,'warning'),
  session_reminder: event('schedule',agenda,'Upcoming Session','Check today’s schedule.'),
  digest: event('schedule',agenda,'Daily agenda','Review today’s Sessions.'),
  session_changed: event('schedule',parent(course),'Session time changed','Check the revised schedule.',urgent,'action'),
  location_changed: event('schedule',parent(course),'Location changed','Check the new Session location.',urgent,'action'),
  session_cancelled: event('schedule',parent(course),'Session cancelled','Review the updated schedule.',urgent,'warning'),
  session_restored: event('schedule',parent(course),'Session restored','Review the updated schedule.',transactional),
  student_time_changed: event('schedule',course,'Time assigned','Check the weekly Session time.'),
  student_time_unassigned: event('schedule',course,'Time removed','Review the weekly schedule.',transactional,'action'),
  waiver_required: event('schedule',parent(students),'Signature required','Open student forms to review and sign.',transactional,'action'),
  waiver_completed: event('schedule',students,'Form signed','The signed document is available.'),
  buds_due: event('schedule',parent(agenda),'Check-in due','Complete today’s BUDS check-in.',urgent,'action'),
  buds_completed: event('schedule',instructor(agenda),'Check-in updated','Review today’s roster.'),
  attendance: event('schedule',parent(course),'Attendance updated','Review the Session record.'),
  progress: event('schedule',parent(students),'Progress update','Open student activity to view the update.'),
  cheer: event('schedule',instructor(students),'New cheer','Check student activity.'),
  account_changed: event('account',account,'Account updated','Review your account details.',transactional),
  security_changed: event('account',account,'Security settings updated','Review your account activity.',transactional,'warning'),
  message: event('account',account,'New message','Sign in to read your message.'),
  review: event('account',instructor(account),'New parent review','Sign in to view the review.'),
}
export type EventName = keyof typeof events
export function resolveEvent(name: string, role: Role) {
  if (!Object.hasOwn(events,name)) return
  const spec = events[name as EventName]
  const route = spec.routes[role]
  if (route) return {...spec,route}
}

