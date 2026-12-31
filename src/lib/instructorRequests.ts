import type { InstructorBookingRequest } from './api/bookingRequests'
import type { DescribedItem, ScheduleRequest, SessionCard, WeeklyCard } from './api/schedule'
import type { CalendarSession } from './instructorCalendar'
import { isoWeekdayFromDateKey } from './timeZone/calendar'
import { clockLabel, weekdayLabel, whenLabel } from './scheduleText'

/** A first weekly enrollment waiting for review, or a schedule request. One list for the calendar and the Requests screen. */
export type PendingRequest = { id: string; at: string } & ({ type: 'booking'; booking: InstructorBookingRequest } | { type: 'schedule'; request: ScheduleRequest })

/** Bookings that belong to a schedule request are reviewed there, never alone. */
export function mergeRequests(bookings: InstructorBookingRequest[], requests: ScheduleRequest[]): PendingRequest[] {
  const grouped = new Set(requests.flatMap(r => r.items.map(i => i.booking_id)))
  return [
    ...bookings.filter(b => !grouped.has(b.id)).map(booking => ({ id: booking.id, at: booking.created_at, type: 'booking' as const, booking })),
    ...requests.map(request => ({ id: request.id, at: request.created_at, type: 'schedule' as const, request })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
}
export const requestStudents = (items: Pick<DescribedItem, 'student'>[]) => [...new Set(items.map(i => i.student))].join(' and ')
export function requestTitle(request: ScheduleRequest): string {
  const { items, kind } = request, count = items.length, students = new Set(items.map(i => i.child)).size
  return kind === 'reschedule' ? 'Change of time' : kind === 'weekly' ? (count > 1 ? 'Weekly times' : 'Weekly time')
    : kind === 'block' ? `${count} Sessions` : students > 1 ? `${count} Sessions together` : count > 1 ? `${count} Sessions` : 'One Session'
}
/** Who, what and when in one line. */
export function requestLine(row: PendingRequest): string {
  if (row.type === 'booking') return `${row.booking.swimmer_name} · ${row.booking.course_name} · ${weekdayLabel(row.booking.day_of_week)}s · ${clockLabel(row.booking.slot_start_time)}`
  const [first] = row.request.items, more = row.request.items.length - 1
  if (!first) return row.request.family
  const when = first.after ? whenLabel(first.after) : ''
  return `${requestStudents(row.request.items)} · ${first.course} · ${first.before ? `${whenLabel(first.before)} to ${when}` : when}${more ? ` and ${more} more` : ''}`
}

type Card = SessionCard | WeeklyCard | undefined
function touches(session: CalendarSession, classId: string | undefined, card: Card, start: string | undefined) {
  if (!card || classId !== session.courseId) return false
  if ('base_date' in card) return card.base_date === session.baseDate && card.base_start === session.baseStart
  return card.day === isoWeekdayFromDateKey(session.baseDate) && start?.slice(0, 5) === session.baseStart
}
/** Pending requests that ask for this Session, or ask to leave it. */
export function requestsForSession(session: CalendarSession, rows: PendingRequest[]): PendingRequest[] {
  if (session.cancelled || Date.parse(session.source.starts_at) <= Date.now()) return []
  return rows.filter(row => row.type === 'booking'
    ? row.booking.course_id === session.courseId && row.booking.day_of_week === isoWeekdayFromDateKey(session.baseDate) && row.booking.slot_start_time.slice(0, 5) === session.baseStart
    : row.request.items.some(i => touches(session, i.class, i.after, i.start) || touches(session, i.from_class, i.before, i.from_start)))
}
