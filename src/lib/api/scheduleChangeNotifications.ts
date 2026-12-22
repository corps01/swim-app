import { formatAppError, throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'

export interface ParentScheduleChangeNotification {
  id: string
  childId: string
  childName: string
  courseId: string
  courseName: string
  sessionDate: string | null
  dayOfWeek: number | null
  eventType: 'session_cancelled' | 'session_changed' | 'session_restored' | 'student_time_changed' | 'student_time_unassigned'
  isCancelled: boolean
  startTime: string | null
  endTime: string | null
  note: string | null
  createdAt: string
  readAt: string | null
}

export async function fetchParentScheduleChangeNotifications(childId?: string): Promise<ParentScheduleChangeNotification[]> {
  const query = getSupabaseClient().from('schedule_change_notifications')
    .select('id,child_id,class_id,session_date,day_of_week,event_type,is_cancelled,start_time,end_time,note,created_at,read_at,classes(name),children(first_name,last_name)')
    .order('created_at', { ascending: false }).limit(30)
  if (childId) query.eq('child_id', childId)
  const { data, error } = await query
  if (error) throw new Error(`${formatAppError(error)} Run docs/sql/34-schedule-change-notifications.sql if this feature is not installed.`)
  return (data ?? []).flatMap(row => {
    const course = Array.isArray(row.classes) ? row.classes[0] : row.classes
    const child = Array.isArray(row.children) ? row.children[0] : row.children
    if (!course || !child) return []
    return [{
      id: row.id,
      childId: row.child_id,
      childName: `${child.first_name} ${child.last_name ?? ''}`.trim(),
      courseId: row.class_id,
      courseName: course.name,
      sessionDate: typeof row.session_date === 'string' ? row.session_date.slice(0, 10) : null,
      dayOfWeek: typeof row.day_of_week === 'number' ? row.day_of_week : null,
      eventType: row.event_type as ParentScheduleChangeNotification['eventType'],
      isCancelled: row.is_cancelled,
      startTime: row.start_time?.slice(0, 5) ?? null,
      endTime: row.end_time?.slice(0, 5) ?? null,
      note: row.note,
      createdAt: row.created_at,
      readAt: row.read_at,
    }]
  })
}

export async function markScheduleChangeNotificationRead(id: string): Promise<void> {
  const { error } = await getSupabaseClient().from('schedule_change_notifications')
    .update({ read_at: new Date().toISOString() }).eq('id', id)
  throwIfSupabaseError(error)
  window.dispatchEvent(new Event('inbox-updated'))
}
