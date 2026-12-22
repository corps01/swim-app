import type { SwimCourse } from '../types/course'
import type { AgendaSwimmerSummary, InstructorAgenda } from './api/agenda'
import { addMinutesToClock, buildCourseSlots, clockToMinutes, normalizeClock, parseSlotInterval } from './courseSchedule'
import { formatCalendarDateKey, isCalendarDateKey, isoWeekdayFromDateKey } from './timeZone/calendar'
import { zonedWallTimeToUtc } from './timeZone/zonedTime'

export type InstructorCalendarView = 'day' | 'week' | 'month'
export interface CalendarRule {
  id: string; courseId: string; day: number; start: string; end: string
  from: string; until: string | null; capacity: number; locationDetail: string | null
}
export interface CalendarException {
  courseId: string; date: string; cancelled: boolean; start: string | null; end: string | null; note: string | null
}
export interface CalendarEnrollment { courseId: string; childId: string }
export interface CalendarAssignment extends CalendarEnrollment { day: number; start: string }
export interface InstructorCalendarSource {
  courses: SwimCourse[]; rules: CalendarRule[]; exceptions: CalendarException[]
  enrollments: CalendarEnrollment[]; assignments: CalendarAssignment[]
}
export interface CalendarSession {
  id: string; date: string; ruleId: string; courseId: string; courseName: string
  location: string; locationDetail: string | null; timezone: string
  start: string; end: string; recurringStart: string | null; day: number
  windowStart: string; windowEnd: string; interval: number | null
  capacity: number | null; childIds: string[]; remaining: number | null
  cancelled: boolean; changed: boolean; note: string | null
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

export function buildInstructorCalendar(source: InstructorCalendarSource, start: string, end: string): CalendarSession[] {
  const courses = new Map(source.courses.map(c => [c.id, c]))
  const exceptions = new Map(source.exceptions.map(e => [`${e.courseId}:${e.date}`, e]))
  const enrolled = new Map<string, Set<string>>()
  for (const row of source.enrollments) {
    const ids = enrolled.get(row.courseId) ?? new Set<string>(); ids.add(row.childId); enrolled.set(row.courseId, ids)
  }
  const assigned = new Map<string, Set<string>>()
  for (const row of source.assignments) {
    if (!enrolled.get(row.courseId)?.has(row.childId)) continue
    const key = `${row.courseId}:${row.day}:${row.start}`
    const ids = assigned.get(key) ?? new Set<string>(); ids.add(row.childId); assigned.set(key, ids)
  }
  const result: CalendarSession[] = []
  for (const date of calendarDates(start, end)) {
    const day = isoWeekdayFromDateKey(date)
    for (const rule of source.rules) {
      const course = courses.get(rule.courseId)
      if (!course || rule.day !== day || date < rule.from || (rule.until && date > rule.until)) continue
      const exception = exceptions.get(`${course.id}:${date}`)
      const blockStart = exception?.start ?? rule.start, blockEnd = exception?.end ?? rule.end
      const interval = parseSlotInterval(course.slot_interval_minutes)
      const slots = interval ? buildCourseSlots(blockStart, blockEnd, interval) : [{ start: blockStart, end: blockEnd }]
      const delta = (clockToMinutes(blockStart) ?? 0) - (clockToMinutes(rule.start) ?? 0)
      for (const slot of slots) {
        const recurringStart = interval ? addMinutesToClock(slot.start, -delta) : null
        // Exception times remain tied to the original weekly assignments, including shortened windows.
        if (interval && (!recurringStart || recurringStart < rule.start || recurringStart >= rule.end || (addMinutesToClock(recurringStart, interval) ?? '99:99') > rule.end)) continue
        const childIds = interval
          ? [...(assigned.get(`${course.id}:${day}:${recurringStart}`) ?? [])]
          : [...(enrolled.get(course.id) ?? [])]
        const capacity = interval ? rule.capacity : course.max_capacity
        result.push({
          id: `${rule.id}:${date}:${recurringStart ?? 'block'}`, date, ruleId: rule.id, courseId: course.id, courseName: course.name,
          location: course.location?.trim() || 'Location not set', locationDetail: rule.locationDetail, timezone: course.timezone,
          start: normalizeClock(slot.start)!, end: normalizeClock(slot.end)!, recurringStart, day,
          windowStart: blockStart, windowEnd: blockEnd, interval,
          capacity, childIds, remaining: capacity == null ? null : Math.max(0, capacity - childIds.length),
          cancelled: exception?.cancelled ?? false, changed: Boolean(exception && !exception.cancelled), note: exception?.note ?? null,
        })
      }
    }
  }
  return result.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.courseName.localeCompare(b.courseName))
}

export function calendarSessionReadiness(session: CalendarSession, agenda: InstructorAgenda | null, now = new Date()): {
  known: boolean; due: boolean; students: AgendaSwimmerSummary[]; missingBuds: AgendaSwimmerSummary[]
  missingForms: AgendaSwimmerSummary[]; flagged: AgendaSwimmerSummary[]
} {
  const due = session.date <= formatCalendarDateKey(now, session.timezone)
  const block = agenda?.date === session.date ? agenda.sessions.find(s => s.scheduleRuleId === session.ruleId) : null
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
  // Available means a saved recurring time, never a blank area outside the Course schedule.
  return !session.cancelled && Boolean(session.recurringStart) && (session.remaining ?? 0) > 0
    && session.date >= formatCalendarDateKey(now, session.timezone)
}
export function calendarSessionInstant(session: CalendarSession): number {
  return zonedWallTimeToUtc(session.date, session.start, session.timezone).getTime()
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
    const key = `${session.ruleId}:${session.date}`
    const existing = cancelled.get(key)
    if (existing) {
      existing.start = existing.start < session.start ? existing.start : session.start
      existing.end = existing.end > session.end ? existing.end : session.end
    } else cancelled.set(key, { ...session })
    return false
  })
  return [...active, ...cancelled.values()]
}

/** Consecutive unassigned times share a compact chooser; each choice retains its Session. */
export function groupCalendarOpenSessions(sessions: CalendarSession[]): CalendarSession[][] {
  const groups: CalendarSession[][] = [], last = new Map<string, CalendarSession[]>()
  for (const session of [...sessions].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.id.localeCompare(b.id))) {
    const key = `${session.ruleId}:${session.date}`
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
