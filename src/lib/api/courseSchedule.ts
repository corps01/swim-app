import type { NewCourseScheduleInput } from '../courseSchedule'
import { toPostgresTime } from '../courseSchedule'
import { formatDeviceCalendarDateKey } from '../timeZone/calendar'
import { throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'

export interface CourseScheduleRuleRow {
  day_of_week: number
  max_students?: number
  start_time: string
  end_time: string
  location_detail: string | null
  effective_from: string
  effective_until: string | null
}

export function schedulePayloadForRpc(schedule: NewCourseScheduleInput): Record<string, unknown> {
  return {
    days_of_week: schedule.daysOfWeek,
    capacity_by_day: schedule.capacityByDay ?? {},
    start_time: toPostgresTime(schedule.startTime),
    end_time: toPostgresTime(schedule.endTime),
    location_detail: schedule.locationDetail?.trim() || null,
    effective_from: schedule.seasonStart || formatDeviceCalendarDateKey(),
    effective_until: schedule.seasonEnd || null,
    slot_interval_minutes: schedule.slotIntervalMinutes ?? null,
  }
}

function postgresTimeToInput(raw: string): string {
  const parts = raw.split(':')
  return `${parts[0] ?? '00'}:${parts[1] ?? '00'}`
}

/** Collapse rule rows into the single-block schedule our forms edit. */
export function scheduleInputFromRules(rows: CourseScheduleRuleRow[]): NewCourseScheduleInput | null {
  if (!rows.length) return null

  const first = rows[0]
  if (rows.some(r => r.start_time !== first.start_time || r.end_time !== first.end_time || r.effective_from !== first.effective_from || r.effective_until !== first.effective_until)) throw new Error('This Course has multiple availability windows. Editing them together is not supported; no schedule changes were made.')
  const daysOfWeek = [...new Set(rows.map((row) => row.day_of_week))].sort((a, b) => a - b)
  const seasonStart = rows.reduce(
    (min, row) => (row.effective_from < min ? row.effective_from : min),
    first.effective_from,
  )
  const openEnded = rows.some((row) => row.effective_until == null)
  const seasonEnd = openEnded
    ? null
    : rows.reduce<string | null>((max, row) => {
        const end = row.effective_until
        if (!end) return max
        if (!max || end > max) return end
        return max
      }, null)

  return {
    daysOfWeek,
    capacityByDay: Object.fromEntries(rows.map(r => [r.day_of_week, r.max_students ?? 1])),
    startTime: postgresTimeToInput(first.start_time),
    endTime: postgresTimeToInput(first.end_time),
    locationDetail: first.location_detail,
    seasonStart,
    seasonEnd,
  }
}

export interface CourseSeasonRange {
  seasonStart: string
  seasonEnd: string | null
}

/** One season window per course, from `effective_from` / `effective_until` on its rules. */
export async function fetchCourseSeasonRanges(
  courseIds: string[],
): Promise<Map<string, CourseSeasonRange>> {
  if (courseIds.length === 0) return new Map()
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('class_schedule_rules')
    .select('class_id, effective_from, effective_until')
    .in('class_id', courseIds)

  throwIfSupabaseError(error)

  const grouped = new Map<string, { starts: string[]; ends: (string | null)[] }>()
  for (const row of data ?? []) {
    const courseId = row.class_id as string
    const bucket = grouped.get(courseId) ?? { starts: [], ends: [] }
    bucket.starts.push(String(row.effective_from).slice(0, 10))
    bucket.ends.push(row.effective_until ? String(row.effective_until).slice(0, 10) : null)
    grouped.set(courseId, bucket)
  }

  const ranges = new Map<string, CourseSeasonRange>()
  for (const [courseId, bucket] of grouped) {
    const seasonStart = bucket.starts.reduce((min, value) => (value < min ? value : min))
    const openEnded = bucket.ends.some((value) => value == null)
    const seasonEnd = openEnded
      ? null
      : bucket.ends.reduce<string | null>((max, value) => {
          if (!value) return max
          if (!max || value > max) return value
          return max
        }, null)
    ranges.set(courseId, { seasonStart, seasonEnd })
  }
  return ranges
}

export async function fetchCourseScheduleRules(courseId: string): Promise<CourseScheduleRuleRow[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('class_schedule_rules')
    .select('day_of_week, start_time, end_time, location_detail, effective_from, effective_until, max_students')
    .eq('class_id', courseId)
    .order('day_of_week')

  throwIfSupabaseError(error)
  return data ?? []
}

export interface CourseScheduleException {
  id: string
  exceptionDate: string
  isCancelled: boolean
  startTime: string | null
  endTime: string | null
  note: string | null
}

export async function fetchCourseScheduleExceptions(courseId: string): Promise<CourseScheduleException[]> {
  const { data, error } = await getSupabaseClient().from('class_schedule_exceptions')
    .select('id, exception_date, is_cancelled, override_start_time, override_end_time, note')
    .eq('class_id', courseId).order('exception_date')
  throwIfSupabaseError(error)
  return (data ?? []).map(row => ({ id: row.id, exceptionDate: row.exception_date,
    isCancelled: row.is_cancelled, startTime: row.override_start_time?.slice(0,5) ?? null,
    endTime: row.override_end_time?.slice(0,5) ?? null, note: row.note }))
}

export async function saveCourseScheduleException(input: { courseId: string; date: string; cancelled: boolean; startTime?: string; endTime?: string; note?: string }): Promise<void> {
  if (!input.courseId || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error('Choose a valid session date.')
  if (!input.cancelled && (!input.startTime || !input.endTime || input.endTime <= input.startTime)) throw new Error('A time change needs a valid start and later end time.')
  const { error } = await getSupabaseClient().from('class_schedule_exceptions').upsert({
    class_id: input.courseId, exception_date: input.date, is_cancelled: input.cancelled,
    override_start_time: input.cancelled ? null : input.startTime,
    override_end_time: input.cancelled ? null : input.endTime,
    note: input.note?.trim() || null,
  }, { onConflict: 'class_id,exception_date' })
  throwIfSupabaseError(error)
}

export async function deleteCourseScheduleException(courseId: string, date: string): Promise<void> {
  const { error } = await getSupabaseClient().from('class_schedule_exceptions')
    .delete().eq('class_id', courseId).eq('exception_date', date)
  throwIfSupabaseError(error)
}
