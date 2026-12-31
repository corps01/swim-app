import { fetchInstructorCourse, fetchInstructorCourses, type InstructorCourse } from './courses'
import { getSupabaseClient } from '../supabase'
import { formatAppError, throwIfSupabaseError } from '../errors'
import { isCalendarDateKey, isoWeekdayFromDateKey } from '../timeZone/calendar'
import { normalizeClock } from '../courseSchedule'
import { calendarDates, toCalendarSession, type CalendarSession } from '../instructorCalendar'
import { fetchInstructorSessions } from './schedule'

type QueryError = { message: string; code?: string; details?: string; hint?: string }
/** All rows, with stable ordering supplied by each caller; PostgREST defaults can truncate a roster. */
export async function readCalendarRows(query: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: QueryError | null }>): Promise<Record<string, unknown>[]> {
  const result: Record<string, unknown>[] = [], pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await query(offset, offset + pageSize - 1)
    throwIfSupabaseError(error)
    result.push(...(data ?? []) as Record<string, unknown>[])
    if ((data?.length ?? 0) < pageSize) return result
  }
}

/** Enrolled students a timed Course can't place on any day, so no calendar or roster lists them. */
type WaitingStudents = { courseId: string; count: number }
export interface InstructorCalendar { courses: InstructorCourse[]; sessions: CalendarSession[]; unassigned: WaitingStudents[] }

/** One schedule for every course and location. Places, moves and rosters come from the server; the rest is context for the screen. */
export async function fetchInstructorCalendar(instructorId: string, start: string, end: string, courseId?: string): Promise<InstructorCalendar> {
  calendarDates(start, end)
  const course = courseId ? await fetchInstructorCourse(courseId) : null
  const courses = courseId ? (course?.instructor_id === instructorId ? [course] : []) : await fetchInstructorCourses(instructorId)
  if (!courses.length) return { courses, sessions: [], unassigned: [] }
  const supabase = getSupabaseClient(), scheduled = fetchInstructorSessions(start, end, courseId)
  // Awaited below. This keeps an early failure from being reported as unhandled.
  scheduled.catch(() => {})
  const windows = new Map<string, { day: number; from: string; until: string; start: string; end: string; detail: string | null }[]>()
  const changes = new Map<string, { start: string | null; end: string | null }>(), unassigned: WaitingStudents[] = []
  // Keep URL filters bounded even for instructors with a large Course catalog.
  for (let offset = 0; offset < courses.length; offset += 80) {
    const batch = courses.slice(offset, offset + 80), ids = batch.map(c => c.id)
    const [rules, exceptions, links, assignments] = await Promise.all([
      readCalendarRows((a, b) => supabase.from('class_schedule_rules').select('id,class_id,day_of_week,start_time,end_time,effective_from,effective_until,location_detail').in('class_id', ids).lte('effective_from', end).or(`effective_until.is.null,effective_until.gte.${start}`).order('id').range(a, b)),
      readCalendarRows((a, b) => supabase.from('class_schedule_exceptions').select('id,class_id,exception_date,override_start_time,override_end_time').in('class_id', ids).eq('is_cancelled', false).gte('exception_date', start).lte('exception_date', end).order('id').range(a, b)),
      readCalendarRows((a, b) => supabase.from('child_instructor_relationships').select('id,class_id,child_id').eq('instructor_id', instructorId).in('class_id', ids).in('status', ['active', 'pending']).eq('dated_only', false).order('id').range(a, b)),
      readCalendarRows((a, b) => supabase.from('class_slot_assignments').select('class_id,child_id').in('class_id', ids).order('class_id').order('child_id').order('day_of_week').range(a, b)),
    ])
    for (const r of rules) {
      const list = windows.get(String(r.class_id)) ?? []
      list.push({ day: Number(r.day_of_week), from: String(r.effective_from).slice(0, 10), until: r.effective_until ? String(r.effective_until).slice(0, 10) : '9999-12-31',
        start: normalizeClock(String(r.start_time)) ?? '', end: normalizeClock(String(r.end_time)) ?? '', detail: typeof r.location_detail === 'string' ? r.location_detail : null })
      windows.set(String(r.class_id), list)
    }
    for (const e of exceptions) changes.set(`${e.class_id}:${String(e.exception_date).slice(0, 10)}`, { start: normalizeClock(e.override_start_time as string), end: normalizeClock(e.override_end_time as string) })
    const placed = new Set(assignments.map(row => `${row.class_id}:${row.child_id}`))
    for (const c of batch) {
      if (!c.slot_interval_minutes || c.status === 'cancelled' || c.status === 'completed' || !windows.has(c.id)) continue
      const count = new Set(links.filter(row => row.class_id === c.id && !placed.has(`${c.id}:${row.child_id}`)).map(row => row.child_id)).size
      if (count) unassigned.push({ courseId: c.id, count })
    }
  }
  const byId = new Map(courses.map(c => [c.id, c]))
  const sessions = (await scheduled).map(row => {
    const usual = windows.get(row.class_id)?.find(w => w.day === isoWeekdayFromDateKey(row.date) && w.from <= row.date && row.date <= w.until)
    const change = changes.get(`${row.class_id}:${row.date}`)
    return toCalendarSession(row, { course: byId.get(row.class_id), locationDetail: usual?.detail, dayChanged: Boolean(change),
      window: usual && { start: change?.start ?? usual.start, end: change?.end ?? usual.end } })
  })
  return { courses, sessions, unassigned }
}

/** Saved places for the location filter and the move form. */
export async function fetchLocationNames(instructorId: string): Promise<{ id: string; name: string }[]> {
  const { data, error } = await getSupabaseClient().from('instructor_locations').select('id,name').eq('instructor_id', instructorId).order('name')
  throwIfSupabaseError(error)
  return data ?? []
}

export interface InstructorReminderStatus {
  courseId: string; childId: string; date: string; pending: number; sent: number; failed: number; updatedAt: string
}
export async function fetchInstructorReminderStatus(date: string): Promise<InstructorReminderStatus[]> {
  if (!isCalendarDateKey(date)) throw new Error('Choose a valid reminder date.')
  const { data, error } = await getSupabaseClient().rpc('get_instructor_reminder_status', { p_date: date })
  if (error) throw new Error(formatAppError(error))
  return (data ?? []).map((r: Record<string, unknown>) => ({ courseId: String(r.course_id), childId: String(r.child_id), date: String(r.session_date), pending: Number(r.pending_count), sent: Number(r.sent_count), failed: Number(r.failed_count), updatedAt: String(r.last_attempt_at) }))
}
