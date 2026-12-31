import * as r from './notificationRoutes.ts'

export type Role = 'parent' | 'instructor'
export type Category = 'bookings' | 'payments' | 'schedule' | 'account'
export type Channel = 'in_app' | 'push' | 'email' | 'sms'
const inboxOnly: Channel[] = ['in_app']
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
  return {category,routes,title,body,channels,severity,required:true}
}
/** People can turn these off in the inbox too. Everything else is a service notice that always reaches it. */
const optional = <T extends ReturnType<typeof event>>(spec: T) => ({...spec,required:false})
const parent = (routes: Record<Role,string>) => ({parent:routes.parent})
const instructor = (routes: Record<Role,string>) => ({instructor:routes.instructor})

// The delivery rules live in private.message_kinds (migration 69): the same names, roles, channels and required flag.
// scripts/verification/messages.mjs compares the two, so add a kind to both.
// First seven names match the transactional writers in migrations 41–46.
export const events = {
  request: event('bookings',instructor({...booking,instructor:r.SCHEDULE_REQUESTS_ROUTE}),'Booking request','Review the request.',transactional,'action'),
  accepted: event('bookings',{...booking,parent:r.PARENT_PAYMENTS_PATH},'Booking approved','Review the approved enrollment.',transactional),
  closed: event('bookings',parent(booking),'Booking closed','Open the booking to see why.',transactional),
  receipt: event('payments',parent(payments),'Payment received','Your receipt is available in Payments.',transactional),
  paid: event('payments',instructor(payments),'Payment captured','Open Payments for transaction details.',transactional),
  failed: event('payments',parent(payments),'Payment failed','Review the payment before retrying.',transactional,'warning'),
  refund: event('payments',payments,'Refund issued','See Payments for refund details.',transactional),
  enrollment_pending: event('bookings',course,'Enrollment requested','Review the pending enrollment.'),
  booking_confirmed: event('bookings',course,'Enrollment confirmed','Check the Course schedule.',transactional),
  booking_cancelled: event('bookings',course,'Enrollment ended','Check your current Courses.',transactional),
  instructor_opening: optional(event('bookings',parent(waitlist),'A matching time is open','Review this opening. No place has been reserved.',transactional,'action')),
  waitlist_joined: optional(event('bookings',waitlist,'Waitlist updated','Review the new waitlist entry.')),
  spot_offered: event('bookings',parent(waitlist),'A spot is available','Review the offer before it expires.',urgent,'action'),
  offer_expired: event('bookings',waitlist,'Offer expired','Review the Course waitlist.'),
  offer_accepted: event('bookings',instructor(waitlist),'Offer accepted','Review the updated roster.'),
  offer_declined: event('bookings',instructor(waitlist),'Offer declined','Review available spots.'),
  waitlist_removed: event('bookings',parent(waitlist),'Waitlist entry removed','Review your current waitlists.'),
  plan_changed: event('payments',parent(payments),'Payment plan updated','Review pricing and due dates.',transactional),
  invoice_issued: event('payments',parent(payments),'Invoice available','Review your Session invoice.',transactional),
  balance_due: event('payments',parent(payments),'Balance due soon','Check your upcoming Session payment.',urgent,'action'),
  overdue: event('payments',payments,'Payment overdue','Review the outstanding balance.',transactional,'warning'),
  record_updated: optional(event('payments',parent(payments),'Payment record updated','Review the instructor record in Payments.',inboxOnly)),
  document_ready: optional(event('payments',parent(payments),'Billing document ready','Open Payments to view the document.',inboxOnly)),
  seller_changed: event('payments',instructor(payments),'PayPal connection updated','Check the connection status.',transactional),
  course_changed: event('schedule',parent(course),'Course updated','Review the latest Course details.',transactional),
  course_cancelled: event('schedule',parent(course),'Course cancelled','Check your remaining Courses.',urgent,'warning'),
  session_reminder: optional(event('schedule',parent(agenda),'Upcoming Session','Open the Session for its place and entry details.',urgent)),
  entry_ready: optional(event('schedule',parent(booking),'Entry details are ready','Open the Session to see them.',transactional)),
  weekly_time_changed: event('schedule',parent(booking),'Weekly time confirmed','Check the new weekly Session time.',transactional),
  schedule_requested: event('schedule',instructor({...agenda,instructor:r.SCHEDULE_REQUESTS_ROUTE}),'Schedule request','Review the times this family asked for.',transactional,'action'),
  schedule_declined: event('schedule',parent(booking),'Schedule request declined','Your current Sessions stay as they are.',transactional),
  session_booked: event('schedule',parent(booking),'Session booked','Open the Session for its place and policy.',transactional),
  session_moved: event('schedule',parent(booking),'Session moved','Check the new time and place.',urgent,'action'),
  booking_session_cancelled: event('schedule',booking,'Booked Session cancelled','Check the updated schedule.',urgent,'warning'),
  no_show: event('schedule',parent(booking),'Missed Session recorded','Open the Session for its policy. Contact the instructor if this is wrong.',transactional),
  no_show_corrected: event('schedule',parent(booking),'Missed Session corrected','The missed Session record was removed.',transactional),
  billing_review: event('payments',instructor({...payments,instructor:r.BILLING_REVIEWS_ROUTE}),'Billing review needed','Decide how to settle a cancelled or missed Session.',transactional,'action'),
  announcement: optional(event('account',{parent:r.INBOX_ROUTE},'Message from your instructor','Open Notifications to read it.',urgent)),
  announcement_test: event('account',{instructor:r.INBOX_ROUTE},'Test message','Only you received this.',urgent),
  digest: optional(event('schedule',agenda,'Daily agenda','Review today’s Sessions.')),
  session_changed: event('schedule',parent(course),'Session time changed','Check the revised schedule.',urgent,'action'),
  location_changed: event('schedule',parent(course),'Location changed','Check the new Session location.',urgent,'action'),
  session_cancelled: event('schedule',parent(course),'Session cancelled','Review the updated schedule.',urgent,'warning'),
  session_restored: event('schedule',parent(course),'Session restored','Review the updated schedule.',transactional),
  student_time_changed: event('schedule',course,'Time assigned','Check the weekly Session time.'),
  student_time_unassigned: event('schedule',course,'Time removed','Review the weekly schedule.',transactional,'action'),
  waiver_required: event('schedule',parent(students),'Signature required','Open forms to review and sign.',transactional,'action'),
  waiver_completed: optional(event('schedule',students,'Form signed','The signed document is available.',inboxOnly)),
  buds_due: event('schedule',parent(agenda),'Check-in due','Complete today’s check-in.',urgent,'action'),
  buds_completed: optional(event('schedule',instructor(agenda),'Check-in updated','Review today’s roster.',inboxOnly)),
  attendance: optional(event('schedule',parent(course),'Attendance updated','Contact your instructor if this looks wrong.',inboxOnly)),
  progress: optional(event('schedule',parent(students),'Progress update','Open activity to view the update.')),
  cheer: optional(event('schedule',instructor(students),'New cheer','Check student activity.',inboxOnly)),
  account_changed: event('account',account,'Account updated','Review your account details.',transactional),
  security_changed: event('account',account,'Security settings updated','Review your account activity.',transactional,'warning'),
  message: event('account',account,'New message','Open Deep Goal to read your message.'),
  review: optional(event('account',instructor(account),'New parent review','Open Deep Goal to read the review.')),
}
export type EventName = keyof typeof events
export function resolveEvent(name: string, role: Role) {
  if (!Object.hasOwn(events,name)) return
  const spec = events[name as EventName]
  const route = spec.routes[role]
  if (route) return {...spec,route}
}

/** Spanish copy for families whose profile asks for it. Other notices use English. */
export const spanish: Partial<Record<EventName,{title:string; body:string}>> = {
  waitlist_joined:{title:'Lista de espera',body:'Te agregamos a la lista de espera.'},
  spot_offered:{title:'Lugar disponible',body:'Revisa la oferta antes de que venza.'},
  offer_expired:{title:'La oferta venció',body:'Puedes consultar tus listas de espera activas.'},
  course_cancelled:{title:'Curso cancelado',body:'Consulta tus otros cursos.'},
  course_changed:{title:'Curso actualizado',body:'Consulta los datos del curso.'},
  booking_cancelled:{title:'Inscripción finalizada',body:'Consulta tus cursos actuales.'},
  session_restored:{title:'Horario habitual restablecido',body:'Consulta el horario actualizado.'},
  student_time_changed:{title:'Cambió el horario semanal',body:'Consulta el nuevo horario.'},
  student_time_unassigned:{title:'Falta asignar el horario semanal',body:'Consulta con tu instructor para confirmar el horario.'},
}

/** What a notice stores about its Session. `session` is where the weekly schedule first put it, so the link survives a move. */
export interface NoticeFacts {
  class_id?: string; child_id?: string; request?: string; booking?: string; date?: string
  session?: {date:string; start:string}
  rule_id?: string; start?: string
}
const id = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const day = /^\d{4}-\d{2}-\d{2}$/
const aboutSession = ['session_reminder','entry_ready','session_booked','session_moved','session_changed','session_restored','no_show','no_show_corrected']
/** The signed-in screen for one notice, or undefined when the role has none. Never carries entry details. */
export function noticeRoute(type:string, role:Role, facts:NoticeFacts = {}): string|undefined {
  const spec = resolveEvent(type,role)
  if (!spec) return
  const {class_id:course,child_id:child,request,booking,session,date} = facts
  if (role==='instructor') {
    if (type==='schedule_requested' && request && id.test(request)) return `${spec.route}?${new URLSearchParams({request})}`
    if (type==='request' && booking && id.test(booking)) return `${spec.route}?${new URLSearchParams({request:booking})}`
    if (type==='booking_session_cancelled' && course && id.test(course) && date && day.test(date)) return `${r.ROSTER_ROUTE}/${course}?${new URLSearchParams({date})}`
  } else if ((type==='accepted' || type==='closed') && booking && id.test(booking)) {
    return `${r.PARENT_PAYMENTS_PATH}?${new URLSearchParams({booking})}`
  } else if (type==='schedule_declined' && request && id.test(request)) {
    return `${spec.route}?${new URLSearchParams({view:'requests',request})}`
  } else if (type==='instructor_opening' && course && id.test(course) && facts.rule_id && id.test(facts.rule_id) && facts.start && /^\d{2}:\d{2}:\d{2}$/.test(facts.start)) {
    return `${r.BOOKING_REVIEW_ROUTE}?${new URLSearchParams({course,rule:facts.rule_id,start:facts.start})}`
  } else if (aboutSession.includes(type) && course && id.test(course) && child && id.test(child)
    && session && day.test(session.date) && /^\d{2}:\d{2}$/.test(session.start)) {
    return `${r.FAMILY_SESSION_ROUTE}?${new URLSearchParams({courseId:course,session:session.date,start:session.start,childId:child})}`
  }
  return spec.route
}

