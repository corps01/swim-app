import type { UpcomingSessionAlarm } from '../../services/localNotifications'
import { shiftCalendarDate } from '../instructorCalendar'
import { formatDeviceCalendarDateKey } from '../timeZone/calendar'
import { fetchFamilySessions } from './schedule'

/**
 * Sessions for the signed-in parent's students over the next two weeks. The server applies moves,
 * cancellations and one-time bookings. Entry details are never part of an alarm.
 */
export async function fetchUpcomingSessionAlarms(): Promise<UpcomingSessionAlarm[]> {
  const today = formatDeviceCalendarDateKey()
  const sessions = await fetchFamilySessions(shiftCalendarDate(today, -1), shiftCalendarDate(today, 14))
  return sessions.filter(row => !row.cancelled).map(row => ({
    courseId: row.class_id, childId: row.child_id, childName: row.student, sessionDate: row.date, startsAt: row.starts_at, timeZone: row.timezone,
  }))
}
