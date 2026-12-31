import { formatCalendarDateKey } from './timeZone/calendar'
import { formatDateOnlyForDisplay } from './dateOnly'

/** ISO weekday: 1 = Monday … 7 = Sunday */
export const ISO_WEEKDAYS: { value: number; label: string; short: string }[] = [
  { value: 1, label: 'Monday', short: 'Mon' },
  { value: 2, label: 'Tuesday', short: 'Tue' },
  { value: 3, label: 'Wednesday', short: 'Wed' },
  { value: 4, label: 'Thursday', short: 'Thu' },
  { value: 5, label: 'Friday', short: 'Fri' },
  { value: 6, label: 'Saturday', short: 'Sat' },
  { value: 7, label: 'Sunday', short: 'Sun' },
]

export const SLOT_INTERVAL_OPTIONS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60] as const
export type SlotIntervalMinutes = (typeof SLOT_INTERVAL_OPTIONS)[number]

export interface CourseTimeSlot {
  start: string
  end: string
}

export interface NewCourseScheduleInput {
  daysOfWeek: number[]
  /** Maximum students in each full Session, owned by the weekly rule. */
  capacityByDay?: Record<number, number>
  startTime: string
  endTime: string
  locationDetail?: string | null
  seasonStart?: string | null
  seasonEnd?: string | null
  /** Minutes per child session inside the course block. Null = whole block. */
  slotIntervalMinutes?: SlotIntervalMinutes | null
}

export function formatTime12h(hhmm: string): string {
  const [hh, mm] = hhmm.split(':')
  const hour = Number(hh)
  const minute = (mm ?? '00').slice(0, 2).padStart(2, '0')
  const period = hour >= 12 ? 'PM' : 'AM'
  const h12 = hour % 12 === 0 ? 12 : hour % 12
  return `${h12}:${minute} ${period}`
}

export function formatTimeRange12h(start: string, end: string): string {
  return `${formatTime12h(start)} – ${formatTime12h(end)}`
}

/** Normalize Postgres `time` or `<input type="time">` values to HH:MM. */
export function normalizeClock(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null
  const parts = raw.trim().split(':')
  const hour = Number(parts[0])
  const minute = Number((parts[1] ?? '00').slice(0, 2))
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) return null
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

export function clockToMinutes(hhmm: string): number | null {
  const clock = normalizeClock(hhmm)
  if (!clock) return null
  const [hour, minute] = clock.split(':').map(Number)
  return hour * 60 + minute
}

export function addMinutesToClock(hhmm: string, minutes: number): string | null {
  const start = clockToMinutes(hhmm)
  if (start == null) return null
  const total = start + minutes
  if (total < 0 || total >= 24 * 60) return null
  const hour = Math.floor(total / 60)
  const minute = total % 60
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

export function parseSlotInterval(value: unknown): SlotIntervalMinutes | null {
  const n = typeof value === 'number' ? value : Number(value)
  return SLOT_INTERVAL_OPTIONS.includes(n as SlotIntervalMinutes)
    ? (n as SlotIntervalMinutes)
    : null
}

export function buildCourseSlots(
  startTime: string,
  endTime: string,
  intervalMinutes: number | null | undefined,
): CourseTimeSlot[] {
  const interval = parseSlotInterval(intervalMinutes)
  const start = normalizeClock(startTime)
  const end = normalizeClock(endTime)
  if (!interval || !start || !end) return []

  const slots: CourseTimeSlot[] = []
  let cursor = start
  while (true) {
    const next = addMinutesToClock(cursor, interval)
    if (!next || next > end) break
    slots.push({ start: cursor, end: next })
    cursor = next
  }
  return slots
}

/** Number of one-on-one time slots in a course block, or null for whole-block sessions. */
export function courseSlotCount(schedule: NewCourseScheduleInput): number | null {
  if (!parseSlotInterval(schedule.slotIntervalMinutes)) return null
  return buildCourseSlots(schedule.startTime, schedule.endTime, schedule.slotIntervalMinutes).length
}

/** Number of scheduled teaching days in an inclusive season range. */
export function courseMeetingDayCount(
  daysOfWeek: number[],
  seasonStart?: string | null,
  seasonEnd?: string | null,
): number | null {
  if (!daysOfWeek.length || !seasonStart || !seasonEnd) return null
  const start = new Date(`${seasonStart}T00:00:00Z`)
  const end = new Date(`${seasonEnd}T00:00:00Z`)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return null
  const selected = new Set(daysOfWeek)
  let count = 0
  for (const cursor = new Date(start); cursor <= end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const weekday = cursor.getUTCDay() || 7
    if (selected.has(weekday)) count += 1
  }
  return count
}

export function validateCourseCapacity(
  schedule: NewCourseScheduleInput,
  maxCapacity: number | null | undefined,
): string | null {
  if (maxCapacity == null) return null
  if (!Number.isInteger(maxCapacity) || maxCapacity < 1) {
    return 'The course maximum must be a whole number of at least 1.'
  }

  const slotCount = courseSlotCount(schedule)
  const weeklyPlaces = slotCount != null && slotCount > 0 && schedule.daysOfWeek.length > 0
    ? slotCount * schedule.daysOfWeek.reduce((total, day) => total + (schedule.capacityByDay?.[day] ?? 1), 0)
    : null
  if (weeklyPlaces != null && maxCapacity > weeklyPlaces) {
    return `The course maximum cannot exceed the ${weeklyPlaces} weekly places across the selected days.`
  }
  return null
}

export function assignedSlotRange(
  slotStartTime: string | null | undefined,
  intervalMinutes: number | null | undefined,
): CourseTimeSlot | null {
  const start = normalizeClock(slotStartTime)
  const interval = parseSlotInterval(intervalMinutes)
  if (!start || !interval) return null
  const end = addMinutesToClock(start, interval)
  return end ? { start, end } : null
}

export function assignedSlotLabel(
  slotStartTime: string | null | undefined,
  intervalMinutes: number | null | undefined,
): string | null {
  const range = assignedSlotRange(slotStartTime, intervalMinutes)
  return range ? formatTimeRange12h(range.start, range.end) : null
}

export interface SessionSlotAssignment {
  dayOfWeek: number
  slotStartTime: string
}

export function weekdayShort(dayOfWeek: number): string {
  return ISO_WEEKDAYS.find((day) => day.value === dayOfWeek)?.short ?? `Day ${dayOfWeek}`
}

export function weekdayLong(dayOfWeek: number): string {
  return ISO_WEEKDAYS.find((day) => day.value === dayOfWeek)?.label ?? `Day ${dayOfWeek}`
}

/** "Mon, Wed & Fri" */
export function weekdayListLabel(days: number[]): string {
  const names = days.map(weekdayShort)
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`
}

/** One label for where today falls in a course's dates, shared by the course list and course page. */
export function courseTermStatus(start: string | null | undefined, end: string | null | undefined, timeZone: string): 'Upcoming' | 'Active' | 'Ended' {
  const today = formatCalendarDateKey(new Date(), timeZone)
  if (start && today < start) return 'Upcoming'
  return end && today > end ? 'Ended' : 'Active'
}

/** Rewrites the saved "Mon & Tue & Wed & Thu · 4:00 PM" text the way the rest of the app writes days. */
export function tidyScheduleDays(text: string | null | undefined): string {
  return (text ?? '').trim().replace(
    /\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?: & (?:Mon|Tue|Wed|Thu|Fri|Sat|Sun))+\b/g,
    (list) => formatDaySpanLabel(list.split(' & ').map((name) => ISO_WEEKDAYS.find((day) => day.short === name)?.value ?? 0)),
  )
}

/** `16:00` → `1600` for URLs. */
export function slotParamFromClock(clock: string): string {
  return (normalizeClock(clock) ?? clock).replace(':', '')
}

/** `1600` (or `16:00`) → `16:00`; null when it isn't a valid clock time. */
export function clockFromSlotParam(param: string | null | undefined): string | null {
  const match = /^(\d{2}):?(\d{2})$/.exec(param?.trim() ?? '')
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || minute > 59) return null
  return `${match[1]}:${match[2]}`
}

export function assignmentLabel(
  assignment: SessionSlotAssignment,
  intervalMinutes: number | null | undefined,
): string {
  const time = assignedSlotLabel(assignment.slotStartTime, intervalMinutes) ?? formatTime12h(assignment.slotStartTime)
  return `${weekdayShort(assignment.dayOfWeek)} · ${time}`
}

export function formatSlotAssignments(
  assignments: SessionSlotAssignment[] | null | undefined,
  intervalMinutes: number | null | undefined,
): string | null {
  if (!assignments?.length) return null
  const ordered = [...assignments].sort(
    (a, b) => a.dayOfWeek - b.dayOfWeek || a.slotStartTime.localeCompare(b.slotStartTime),
  )
  return ordered.map((row) => assignmentLabel(row, intervalMinutes)).join(' · ')
}

/** Groups by time so "Mon–Sat · 4:00 PM – 4:15 PM" instead of repeating each day. */
export function formatDaySpanLabel(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b)
  if (sorted.length === 0) return ''
  if (sorted.length === 1) return weekdayShort(sorted[0])
  const consecutive = sorted.every((day, index) => index === 0 || day === sorted[index - 1] + 1)
  if (consecutive && sorted.length >= 3) {
    return `${weekdayShort(sorted[0])}–${weekdayShort(sorted[sorted.length - 1])}`
  }
  return weekdayListLabel(sorted)
}

export function formatSlotAssignmentsCondensed(
  assignments: SessionSlotAssignment[] | null | undefined,
  intervalMinutes: number | null | undefined,
): string | null {
  if (!assignments?.length) return null
  const ordered = [...assignments].sort(
    (a, b) => a.dayOfWeek - b.dayOfWeek || a.slotStartTime.localeCompare(b.slotStartTime),
  )
  const byTime = new Map<string, number[]>()
  for (const row of ordered) {
    const time =
      assignedSlotLabel(row.slotStartTime, intervalMinutes) ?? formatTime12h(row.slotStartTime)
    const days = byTime.get(time) ?? []
    days.push(row.dayOfWeek)
    byTime.set(time, days)
  }
  const parts = [...byTime.entries()].map(
    ([time, days]) => `${formatDaySpanLabel(days)} · ${time}`,
  )
  return parts.length === 1 ? parts[0] : parts.join('; ')
}

/** Parent-facing session time: assigned slots (condensed), legacy single slot, or the course time when everyone shares it. */
export function parentEnrollmentTimeLabel(enrollment: {
  scheduleDetails?: string | null
  slotStartTime?: string | null
  slotIntervalMinutes?: number | null
  slotAssignments?: SessionSlotAssignment[] | null
  /** The student only holds single Sessions, so no weekly time will follow. */
  datedOnly?: boolean
}): string {
  const fromAssignments = formatSlotAssignmentsCondensed(
    enrollment.slotAssignments,
    enrollment.slotIntervalMinutes,
  )
  if (fromAssignments) return fromAssignments
  const slot = assignedSlotLabel(enrollment.slotStartTime, enrollment.slotIntervalMinutes)
  if (slot) return slot
  if (enrollment.datedOnly) return 'Single Sessions'
  // Without a Session length everyone attends the whole course time.
  if (enrollment.slotIntervalMinutes == null && enrollment.scheduleDetails) return tidyScheduleDays(enrollment.scheduleDetails)
  return 'Time not assigned yet'
}

export function validateCourseSchedule(
  schedule: NewCourseScheduleInput,
  maxCapacity?: number | null,
): string | null {
  if (schedule.daysOfWeek.length === 0) {
    return 'Select at least one day this course meets.'
  }
  if (!schedule.startTime || !schedule.endTime) {
    return 'Start and end times are required.'
  }
  const startClock = normalizeClock(schedule.startTime)
  const endClock = normalizeClock(schedule.endTime)
  if (!startClock || !endClock) return 'Enter valid start and end times.'
  if (startClock >= endClock) {
    return 'End time must be after start time.'
  }
  if (
    schedule.seasonStart &&
    schedule.seasonEnd &&
    schedule.seasonEnd < schedule.seasonStart
  ) {
    return 'Season end must be on or after season start.'
  }
  if (schedule.daysOfWeek.some(d => !Number.isInteger(d) || d<1 || d>7 || !Number.isInteger(schedule.capacityByDay?.[d] ?? 1) || (schedule.capacityByDay?.[d] ?? 1)<1 || (schedule.capacityByDay?.[d] ?? 1)>100)) return 'Session capacity must be a whole number from 1 to 100.'
  const interval = parseSlotInterval(schedule.slotIntervalMinutes)
  if (schedule.slotIntervalMinutes != null && !interval) return 'Choose a 5–60 minute Session in five-minute increments.'
  if (interval) {
    const start = clockToMinutes(schedule.startTime)
    const end = clockToMinutes(schedule.endTime)
    if (start != null && end != null && start + interval > end) {
      return 'Slot length must fit inside the course block.'
    }
  }
  return validateCourseCapacity(schedule, maxCapacity)
}

/** "Season: Oct 1, 2026 – Dec 15, 2026", or a one-sided range when only one date is set. */
export function formatSeasonRangeLabel(
  seasonStart: string | null | undefined,
  seasonEnd: string | null | undefined,
): string | null {
  const start = seasonStart?.trim() ? formatDateOnlyForDisplay(seasonStart) : ''
  const end = seasonEnd?.trim() ? formatDateOnlyForDisplay(seasonEnd) : ''
  if (start && end) return `Season: ${start} – ${end}`
  if (start) return `Season: from ${start}`
  if (end) return `Season: through ${end}`
  return null
}

/** Normalize `<input type="time">` value to HH:MM:SS for Postgres `time`. */
export function toPostgresTime(hhmm: string): string {
  const parts = hhmm.split(':')
  const hh = parts[0]?.padStart(2, '0') ?? '00'
  const mm = parts[1]?.padStart(2, '0') ?? '00'
  return `${hh}:${mm}:00`
}

/** Shift a pool-local HH:mm clock by the delta between a recurring and one-off session start. */
export function shiftClockForScheduleOverride(clock: string, recurringStart: string, overrideStart: string): string {
  const seconds = (value: string) => { const [h,m,s=0] = value.split(':').map(Number); return h*3600+m*60+s }
  const shifted = ((seconds(clock) + seconds(overrideStart) - seconds(recurringStart)) % 86400 + 86400) % 86400
  const h = Math.floor(shifted/3600), m = Math.floor((shifted%3600)/60), s = shifted%60
  return [h,m,s].map(value=>String(value).padStart(2,'0')).join(':')
}
