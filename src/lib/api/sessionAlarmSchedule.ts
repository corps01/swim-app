import { assignmentForWeekday, fetchSlotAssignments } from './courseSlots'
import { shiftClockForScheduleOverride } from '../courseSchedule'
import { POOL_TIMEZONE_API_FALLBACK } from '../timeZone/pool'
import { addCalendarDays, formatCalendarDateKey } from '../timeZone/calendar'
import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'
import type { UpcomingSessionAlarm } from '../../services/localNotifications'

const HORIZON_DAYS = 14

interface RuleRow {
  courseId: string
  dayOfWeek: number
  startTime: string
  effectiveFrom: string
  effectiveUntil: string | null
}

interface ExceptionRow {
  isCancelled: boolean
  overrideStartTime: string | null
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null
}

function isoDayOfWeek(dateKey: string): number {
  const [year, month, day] = dateKey.split('-').map(Number)
  const weekday = new Date(Date.UTC(year, month - 1, day, 12)).getUTCDay()
  return weekday === 0 ? 7 : weekday
}

/**
 * Sessions for the signed-in parent's swimmers over the next two weeks.
 * Start times stay as pool-local clocks; the alarm service converts them.
 */
export async function fetchUpcomingSessionAlarms(userId: string): Promise<UpcomingSessionAlarm[]> {
  const supabase = getSupabaseClient()

  const { data: links, error: linkError } = await supabase
    .from('parent_child_relationships')
    .select('child_id')
    .eq('parent_id', userId)
  if (linkError) throw new Error(formatAppError(linkError))

  const childIds = (links ?? [])
    .map((row) => asRecord(row)?.child_id)
    .filter((id): id is string => typeof id === 'string')
  if (childIds.length === 0) return []

  const [{ data: children, error: childError }, { data: enrollments, error: enrollmentError }] =
    await Promise.all([
      supabase.from('children').select('id, first_name, last_name').in('id', childIds),
      supabase
        .from('child_instructor_relationships')
        .select('child_id, class_id, status, slot_start_time')
        .in('child_id', childIds)
        .eq('status', 'active'),
    ])
  if (childError) throw new Error(formatAppError(childError))
  if (enrollmentError) throw new Error(formatAppError(enrollmentError))

  const nameByChild = new Map<string, string>()
  for (const row of children ?? []) {
    const record = asRecord(row)
    if (!record || typeof record.id !== 'string') continue
    const first = typeof record.first_name === 'string' ? record.first_name.trim() : ''
    const last = typeof record.last_name === 'string' ? record.last_name.trim() : ''
    nameByChild.set(record.id, `${first} ${last}`.trim() || 'your swimmer')
  }

  const courseIds = new Set<string>()
  const pairs: Array<{ childId: string; courseId: string }> = []
  for (const row of enrollments ?? []) {
    const record = asRecord(row)
    if (!record || typeof record.child_id !== 'string' || typeof record.class_id !== 'string') continue
    courseIds.add(record.class_id)
    pairs.push({ childId: record.child_id, courseId: record.class_id })
  }
  if (courseIds.size === 0) return []

  const ids = [...courseIds]
  const [{ data: courses, error: courseError }, { data: rules, error: ruleError }, { data: exceptions, error: exceptionError }] =
    await Promise.all([
      supabase.from('classes').select('id, timezone').in('id', ids),
      supabase
        .from('class_schedule_rules')
        .select('class_id, day_of_week, start_time, effective_from, effective_until')
        .in('class_id', ids),
      supabase
        .from('class_schedule_exceptions')
        .select('class_id, exception_date, is_cancelled, override_start_time')
        .in('class_id', ids),
    ])
  if (courseError) throw new Error(formatAppError(courseError))
  if (ruleError) throw new Error(formatAppError(ruleError))
  if (exceptionError) throw new Error(formatAppError(exceptionError))

  const zoneByCourse = new Map<string, string>()
  for (const row of courses ?? []) {
    const record = asRecord(row)
    if (!record || typeof record.id !== 'string') continue
    zoneByCourse.set(
      record.id,
      typeof record.timezone === 'string' && record.timezone ? record.timezone : POOL_TIMEZONE_API_FALLBACK,
    )
  }

  const rulesByCourse = new Map<string, RuleRow[]>()
  for (const row of rules ?? []) {
    const record = asRecord(row)
    if (
      !record ||
      typeof record.class_id !== 'string' ||
      typeof record.day_of_week !== 'number' ||
      typeof record.start_time !== 'string' ||
      typeof record.effective_from !== 'string'
    ) {
      continue
    }
    const list = rulesByCourse.get(record.class_id) ?? []
    list.push({
      courseId: record.class_id,
      dayOfWeek: record.day_of_week,
      startTime: record.start_time,
      effectiveFrom: record.effective_from,
      effectiveUntil: typeof record.effective_until === 'string' ? record.effective_until : null,
    })
    rulesByCourse.set(record.class_id, list)
  }

  const exceptionByKey = new Map<string, ExceptionRow>()
  for (const row of exceptions ?? []) {
    const record = asRecord(row)
    if (!record || typeof record.class_id !== 'string' || typeof record.exception_date !== 'string') continue
    exceptionByKey.set(`${record.class_id}:${record.exception_date}`, {
      isCancelled: record.is_cancelled === true,
      overrideStartTime: typeof record.override_start_time === 'string' ? record.override_start_time : null,
    })
  }

  const slotAssignments = await fetchSlotAssignments([...courseIds], childIds)
  const alarms: UpcomingSessionAlarm[] = []
  const seen = new Set<string>()

  for (const pair of pairs) {
    const timeZone = zoneByCourse.get(pair.courseId)
    const courseRules = rulesByCourse.get(pair.courseId) ?? []
    if (!timeZone || courseRules.length === 0) continue
    const childName = nameByChild.get(pair.childId) ?? 'your swimmer'
    const assignments = slotAssignments.get(`${pair.childId}:${pair.courseId}`) ?? []

    let dateKey = formatCalendarDateKey(new Date(), timeZone)
    for (let day = 0; day < HORIZON_DAYS; day += 1) {
      const exception = exceptionByKey.get(`${pair.courseId}:${dateKey}`)
      if (!exception?.isCancelled) {
        for (const rule of courseRules) {
          if (rule.dayOfWeek !== isoDayOfWeek(dateKey)) continue
          if (dateKey < rule.effectiveFrom) continue
          if (rule.effectiveUntil && dateKey > rule.effectiveUntil) continue
          const match = assignmentForWeekday(assignments, rule.dayOfWeek)
          if (assignments.length > 0 && !match) continue
          const key = `${pair.courseId}:${pair.childId}:${dateKey}`
          if (seen.has(key)) continue
          seen.add(key)
          alarms.push({
            courseId: pair.courseId,
            childId: pair.childId,
            childName,
            sessionDate: dateKey,
            startTime: match?.slotStartTime ? (exception?.overrideStartTime ? shiftClockForScheduleOverride(match.slotStartTime, rule.startTime, exception.overrideStartTime) : match.slotStartTime) : exception?.overrideStartTime ?? rule.startTime,
            timeZone,
          })
        }
      }
      dateKey = addCalendarDays(dateKey, 1, timeZone)
    }
  }

  return alarms
}
