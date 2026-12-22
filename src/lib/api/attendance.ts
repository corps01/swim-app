import { formatAppError, throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'
import {
  getAttendanceMap,
  type AttendanceMark,
} from '../sessionAttendance'

const SQL_HINT = 'Run docs/sql/11-attendance.sql in the Supabase SQL editor.'

function attendanceTableMissing(error: unknown): boolean {
  const message = String((error as { message?: string } | null)?.message ?? '').toLowerCase()
  const code = (error as { code?: string })?.code
  return (code === '42P01' || code === 'PGRST205') && message.includes('attendance_logs')
}

export async function loadSessionAttendance(
  instructorId: string,
  courseId: string,
  dateKey: string,
): Promise<{ marks: Record<string, AttendanceMark>; synced: boolean; warning: string | null }> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('attendance_logs')
    .select('child_id, mark')
    .eq('class_id', courseId)
    .eq('session_date', dateKey)

  if (error) {
    if (attendanceTableMissing(error)) {
      return {
        marks: getAttendanceMap(instructorId, courseId, dateKey),
        synced: false,
        warning: `Attendance is still on this device. ${SQL_HINT}`,
      }
    }
    throw new Error(formatAppError(error))
  }

  const marks: Record<string, AttendanceMark> = {}
  for (const row of data ?? []) {
    const record = row as { child_id?: string; mark?: string }
    if (!record.child_id) continue
    if (record.mark === 'present' || record.mark === 'absent') marks[record.child_id] = record.mark
  }
  return { marks, synced: true, warning: null }
}

export async function persistAttendanceMark(input: {
  courseId: string
  dateKey: string
  childId: string
  mark: AttendanceMark
  markedBy: string
}): Promise<void> {
  const supabase = getSupabaseClient()
  if (input.mark === 'unmarked') {
    const { error } = await supabase
      .from('attendance_logs')
      .delete()
      .eq('class_id', input.courseId)
      .eq('child_id', input.childId)
      .eq('session_date', input.dateKey)
    throwIfSupabaseError(error)
    return
  }

  const { error } = await supabase.from('attendance_logs').upsert(
    {
      class_id: input.courseId,
      child_id: input.childId,
      session_date: input.dateKey,
      mark: input.mark,
      marked_by: input.markedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'class_id,child_id,session_date' },
  )
  throwIfSupabaseError(error)
}
