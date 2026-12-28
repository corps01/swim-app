import { fetchInstructorCourse, fetchInstructorCourses, type InstructorCourse } from './courses'
import { getSupabaseClient } from '../supabase'
import { formatAppError, throwIfSupabaseError } from '../errors'
import { isCalendarDateKey } from '../timeZone/calendar'
import { normalizeClock } from '../courseSchedule'
import { buildInstructorCalendar, calendarDates, type InstructorCalendarSource, type CalendarSession } from '../instructorCalendar'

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
function studentsWithoutTime(source: InstructorCalendarSource, courses: InstructorCourse[]): { courseId: string; count: number }[] {
  const placed = new Set(source.assignments.map(row => `${row.courseId}:${row.childId}`))
  return courses
    .filter(course => course.slot_interval_minutes && course.status !== 'cancelled' && course.status !== 'completed' && source.rules.some(rule => rule.courseId === course.id))
    .map(course => ({ courseId: course.id, count: new Set(source.enrollments.filter(row => row.courseId === course.id && !placed.has(`${row.courseId}:${row.childId}`)).map(row => row.childId)).size }))
    .filter(row => row.count > 0)
}

export async function fetchInstructorCalendar(instructorId: string, start: string, end: string, courseId?: string): Promise<{ courses: InstructorCourse[]; sessions: CalendarSession[]; unassigned: { courseId: string; count: number }[] }> {
  calendarDates(start, end)
  const course = courseId ? await fetchInstructorCourse(courseId) : null
  const courses = courseId ? (course?.instructor_id === instructorId ? [course] : []) : await fetchInstructorCourses(instructorId)
  if (!courses.length) return { courses, sessions: [], unassigned: [] }
  const supabase = getSupabaseClient(), source: InstructorCalendarSource = { courses, rules: [], exceptions: [], enrollments: [], assignments: [] }
  // Keep URL filters bounded even for instructors with a large Course catalog.
  for (let offset = 0; offset < courses.length; offset += 80) {
    const ids = courses.slice(offset, offset + 80).map(c => c.id)
    const [rules, exceptions, links, assignments] = await Promise.all([
      readCalendarRows((a, b) => supabase.from('class_schedule_rules').select('id,class_id,day_of_week,start_time,end_time,effective_from,effective_until,max_students,location_detail').in('class_id', ids).lte('effective_from', end).or(`effective_until.is.null,effective_until.gte.${start}`).order('id').range(a, b)),
      readCalendarRows((a, b) => supabase.from('class_schedule_exceptions').select('id,class_id,exception_date,is_cancelled,override_start_time,override_end_time,note').in('class_id', ids).gte('exception_date', start).lte('exception_date', end).order('id').range(a, b)),
      readCalendarRows((a, b) => supabase.from('child_instructor_relationships').select('id,class_id,child_id,status').eq('instructor_id', instructorId).in('class_id', ids).in('status', ['active', 'pending']).order('id').range(a, b)),
      readCalendarRows((a, b) => supabase.from('class_slot_assignments').select('class_id,child_id,day_of_week,slot_start_time').in('class_id', ids).order('class_id').order('child_id').order('day_of_week').range(a, b)),
    ])
    for (const r of rules) {
      const from = String(r.effective_from ?? '').slice(0, 10), until = r.effective_until ? String(r.effective_until).slice(0, 10) : null
      const ruleStart = normalizeClock(String(r.start_time ?? '')), ruleEnd = normalizeClock(String(r.end_time ?? ''))
      if (!r.id || !r.class_id || !ruleStart || !ruleEnd || !isCalendarDateKey(from) || (until && !isCalendarDateKey(until))) throw new Error('A Course schedule could not be read. Open Course schedule to review it.')
      source.rules.push({ id: String(r.id), courseId: String(r.class_id), day: Number(r.day_of_week), start: ruleStart, end: ruleEnd, from, until, capacity: Number(r.max_students ?? 1), locationDetail: typeof r.location_detail === 'string' ? r.location_detail : null })
    }
    for (const e of exceptions) source.exceptions.push({ courseId: String(e.class_id), date: String(e.exception_date).slice(0, 10), cancelled: e.is_cancelled === true, start: normalizeClock(e.override_start_time as string), end: normalizeClock(e.override_end_time as string), note: typeof e.note === 'string' ? e.note : null })
    for (const l of links) source.enrollments.push({ courseId: String(l.class_id), childId: String(l.child_id) })
    for (const a of assignments) {
      const time = normalizeClock(a.slot_start_time as string)
      if (time) source.assignments.push({ courseId: String(a.class_id), childId: String(a.child_id), day: Number(a.day_of_week), start: time })
    }
  }
  // A closed Course has no places left to offer.
  const closed = new Set(courses.filter(course => course.status === 'cancelled' || course.status === 'completed').map(course => course.id))
  const sessions = buildInstructorCalendar(source, start, end).filter(session => !closed.has(session.courseId) || session.childIds.length > 0)
  return { courses, sessions, unassigned: studentsWithoutTime(source, courses) }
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
