import type { InstructorCourse } from './api/courses'
import type { AgendaSwimmerSummary, InstructorAgenda } from './api/agenda'
import type { InstructorSession } from './api/schedule'
import { formatCalendarDateKey, isCalendarDateKey, isoWeekdayFromDateKey } from './timeZone/calendar'

export type InstructorCalendarView = 'day' | 'week' | 'month'
export interface CalendarSession {
  id: string; date: string; ruleId: string; courseId: string; courseName: string
  location: string; locationId: string | null; locationDetail: string | null; timezone: string
  start: string; end: string; day: number
  /** Where the weekly schedule first put it. Never changes when the Session moves. */
  baseDate: string; baseStart: string
  /** The weekly time students are assigned to. Null when the whole Course attends together. */
  recurringStart: string | null
  /** The Course's usual hours that day, including a changed day. */
  windowStart: string; windowEnd: string; interval: number | null
  capacity: number | null; childIds: string[]; remaining: number | null; held: number
  cancelled: boolean; moved: boolean; changed: boolean; note: string | null
  source: InstructorSession
}

/** Adds what the calendar shows around a scheduled Session. The server decides everything else. */
export function toCalendarSession(row: InstructorSession, extra: {
  course?: Pick<InstructorCourse, 'slot_interval_minutes'>; locationDetail?: string | null; window?: { start: string; end: string }; dayChanged?: boolean
} = {}): CalendarSession {
  return {
    id: `${row.class_id}:${row.base_date}:${row.base_start}`, date: row.date, ruleId: row.rule_id, courseId: row.class_id, courseName: row.course,
    location: row.place?.trim() || 'Location not set', locationId: row.facility_id, locationDetail: row.moved ? null : extra.locationDetail ?? null, timezone: row.timezone,
    start: row.start, end: row.end, day: isoWeekdayFromDateKey(row.base_date), baseDate: row.base_date, baseStart: row.base_start,
    recurringStart: extra.course?.slot_interval_minutes ? row.base_start : null,
    windowStart: extra.window?.start ?? row.start, windowEnd: extra.window?.end ?? row.end, interval: extra.course?.slot_interval_minutes ?? null,
    capacity: row.capacity, childIds: row.students.map(s => s.id), remaining: row.open, held: row.held,
    cancelled: row.cancelled, moved: row.moved, changed: row.moved || Boolean(extra.dayChanged), note: row.note, source: row,
  }
}

/** Date-only arithmetic. UTC is only a carrier for calendar parts, never a Session timezone. */
export function shiftCalendarDate(key: string, days: number): string {
  if (!isCalendarDateKey(key)) throw new Error('Choose a valid calendar date.')
  const [y, m, d] = key.split('-').map(Number)
  const next = new Date(Date.UTC(y, m - 1, d + days, 12))
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`
}
export function calendarMonthStart(key: string): string { return `${key.slice(0, 7)}-01` }
export function calendarWeekStart(key: string): string { return shiftCalendarDate(key, 1 - isoWeekdayFromDateKey(key)) }
export function shiftCalendarMonth(key: string, count: number): string {
  const [year, month, day] = key.split('-').map(Number)
  const first = new Date(Date.UTC(year, month - 1 + count, 1, 12))
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  return `${first.getUTCFullYear()}-${String(first.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`
}
export function calendarRange(view: InstructorCalendarView, date: string): { start: string; end: string } {
  if (view === 'day') { const start = calendarWeekStart(date); return { start, end: shiftCalendarDate(start, 6) } }
  if (view === 'week') { const start = calendarWeekStart(date); return { start, end: shiftCalendarDate(start, 6) } }
  const first = calendarMonthStart(date)
  const last = shiftCalendarDate(calendarMonthStart(shiftCalendarMonth(first, 1)), -1)
  const start = calendarWeekStart(first)
  return { start, end: shiftCalendarDate(last, 7 - isoWeekdayFromDateKey(last)) }
}
export function calendarDates(start: string, end: string): string[] {
  if (!isCalendarDateKey(start) || !isCalendarDateKey(end) || end < start) throw new Error('Invalid calendar range.')
  const result: string[] = []
  for (let date = start; date <= end; date = shiftCalendarDate(date, 1)) {
    if (result.length >= 42) throw new Error('Choose a calendar range of at most six weeks.')
    result.push(date)
  }
  return result
}
export function calendarDateLabel(key: string, options: Intl.DateTimeFormatOptions): string {
  const [year, month, day] = key.split('-').map(Number)
  return new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, day, 12)))
}

export function calendarSessionReadiness(session: CalendarSession, agenda: InstructorAgenda | null, now = new Date()): {
  known: boolean; due: boolean; students: AgendaSwimmerSummary[]; missingBuds: AgendaSwimmerSummary[]
  missingForms: AgendaSwimmerSummary[]; flagged: AgendaSwimmerSummary[]
} {
  const due = session.date <= formatCalendarDateKey(now, session.timezone)
  const block = agenda?.date === session.date ? agenda.sessions.find(s => s.scheduleRuleId === session.ruleId && s.moved === session.moved
    && (!session.moved || (s.baseDate === session.baseDate && s.startTime.slice(0, 5) === session.start))) : null
  const students = block?.swimmers.filter(s => session.childIds.includes(s.childId)) ?? []
  const known = Boolean(block) && students.length === session.childIds.length
  return {
    known, due, students,
    missingBuds: known && due ? students.filter(s => s.budsMissing) : [],
    missingForms: known ? students.filter(s => s.waiverMissing) : [],
    flagged: known && due ? students.filter(s => s.hasHealthAlert) : [],
  }
}
export function isAssignableCalendarSession(session: CalendarSession, now = new Date()): boolean {
  // Available means a scheduled Session, never a blank area outside the Course schedule.
  return !session.cancelled && (session.remaining ?? (session.source.blocked ? 0 : 1)) > 0 && calendarSessionInstant(session) > now.getTime()
}
/** Past and cancelled Sessions stay where they are. */
export const isMovableCalendarSession = (session: CalendarSession, now = new Date()) =>
  !session.cancelled && calendarSessionInstant(session) > now.getTime()
export const calendarSessionInstant = (session: Pick<CalendarSession, 'source'>): number => Date.parse(session.source.starts_at)
/** "2/3 booked", "Full · 3/3" or "2 booked". */
export function calendarOccupancyLabel(session: CalendarSession): string {
  const count = session.childIds.length
  return session.capacity == null ? `${count} booked` : count >= session.capacity ? `Full · ${count}/${session.capacity}` : `${count}/${session.capacity} booked`
}

export function calendarSessionZoneLabel(session: CalendarSession): string {
  return new Intl.DateTimeFormat('en-US', { timeZone: session.timezone, timeZoneName: 'short' })
    .formatToParts(new Date(calendarSessionInstant(session))).find(part => part.type === 'timeZoneName')?.value ?? session.timezone
}

/** A cancelled schedule window needs one notice, rather than one per recurring slot. */
export function collapseCancelledCalendarSessions(sessions: CalendarSession[]): CalendarSession[] {
  const cancelled = new Map<string, CalendarSession>()
  const active = sessions.filter(session => {
    if (!session.cancelled) return true
    const key = `${session.ruleId}:${session.date}:${session.moved}`
    const existing = cancelled.get(key)
    if (existing) {
      existing.start = existing.start < session.start ? existing.start : session.start
      existing.end = existing.end > session.end ? existing.end : session.end
    } else cancelled.set(key, { ...session })
    return false
  })
  return [...active, ...cancelled.values()]
}

/** Consecutive empty times share a compact chooser; each choice retains its Session. */
export function groupCalendarOpenSessions(sessions: CalendarSession[]): CalendarSession[][] {
  const groups: CalendarSession[][] = [], last = new Map<string, CalendarSession[]>()
  for (const session of [...sessions].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.id.localeCompare(b.id))) {
    const key = `${session.ruleId}:${session.date}:${session.moved}`
    const previous = last.get(key)
    if (!session.cancelled && !session.childIds.length && previous && previous.at(-1)!.end === session.start) {
      previous.push(session)
    } else {
      const group = [session]
      groups.push(group)
      if (!session.cancelled && !session.childIds.length) last.set(key, group)
      else last.delete(key)
    }
  }
  return groups
}
