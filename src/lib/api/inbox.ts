import { events, noticeRoute, resolveEvent, type Role } from '../../../supabase/functions/_shared/notificationEvents'
import { billingEnrollmentPath, instructorSubmissionPath, instructorSwimmerPath, instructorCourseWaitlistPath, parentSwimmerCoursePath, parentSwimmerPath, parentWaiverPath } from '../appNavigation'
import { getSupabaseClient } from '../supabase'
import { formatAppError } from '../errors'
import { formatDateOnlyForDisplay } from '../dateOnly'

export const filters = {
  all: 'All', unread: 'Unread', action: 'Action needed', bookings: 'Bookings', payments: 'Payments',
  schedule: 'Schedule', account: 'Account',
}
export type Filter = keyof typeof filters
export interface Notice {
  id: string
  type: string
  title: string
  body: string
  is_read: boolean
  created_at: string
  /** Every alert this row stands for when identical alerts arrived together. */
  ids?: string[]
  metadata: {
    rule_id?: string; start?: string; opening?: string; child_id?: string; class_id?: string; submission_id?: string; enrollment_id?: string
    template_id?: string; delivery?: string; date?: string; mark?: string; request?: string; booking?: string; session?: { date: string; start: string }
  }
}

/** These open the exact Session, request or billing item. */
const linkedNotices = new Set(['request', 'accepted', 'closed', 'schedule_requested', 'schedule_declined', 'session_reminder', 'entry_ready', 'weekly_time_changed', 'instructor_opening', 'session_booked', 'session_moved', 'session_changed', 'session_restored',
  'booking_session_cancelled', 'no_show', 'no_show_corrected', 'billing_review', 'announcement'])

export function destination(item: Notice, role: Role) {
  const spec = resolveEvent(item.type, role)
  const { child_id: child, class_id: course } = item.metadata ?? {}
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
  const { submission_id: submission, enrollment_id: enrollment } = item.metadata ?? {}
  if (linkedNotices.has(item.type)) return noticeRoute(item.type, role, item.metadata ?? {})
  if (role === 'instructor' && submission && uuid.test(submission)) return instructorSubmissionPath(submission)
  if (role === 'instructor' && child && uuid.test(child)) return instructorSwimmerPath(child)
  if (role === 'parent' && enrollment && uuid.test(enrollment))
    return billingEnrollmentPath(enrollment, false, 'pricing')
  if (item.type === 'buds_due') return spec?.route
  if (role === 'instructor' && course && uuid.test(course) && item.type === 'waitlist_joined')
    return instructorCourseWaitlistPath(course)
  if (role === 'parent' && child && uuid.test(child)) {
    if (item.type === 'progress') return parentSwimmerPath(child, { tab: 'activity' })
    const template = item.metadata.template_id
    if (item.type === 'waiver_required' && template && uuid.test(template) && course && uuid.test(course))
      return parentWaiverPath(child, template, course)
    if (item.type.startsWith('waiver_')) return parentSwimmerPath(child, { tab: 'waivers' })
    if (course && uuid.test(course) && spec?.category === 'schedule') return parentSwimmerCoursePath(child, course)
  }
  return spec?.route
}

/** Folds back-to-back identical alerts, such as one per weekday, into a single row. */
function foldRepeats(rows: Notice[]): Notice[] {
  const folded: Notice[] = []
  for (const row of rows) {
    const last = folded.at(-1)
    const same = last && last.type === row.type && last.title === row.title && last.body === row.body
      && last.is_read === row.is_read && last.metadata?.child_id === row.metadata?.child_id
      && last.metadata?.class_id === row.metadata?.class_id
      && last.metadata?.submission_id === row.metadata?.submission_id
      && last.metadata?.enrollment_id === row.metadata?.enrollment_id
      && last.created_at.slice(0, 16) === row.created_at.slice(0, 16)
    if (same) last.ids = [...(last.ids ?? [last.id]), row.id]
    else folded.push({ ...row })
  }
  return folded
}

export async function fetchInbox(userId: string, pageRole: Role, filter: Filter, offset: number, limit: number) {
  const db = getSupabaseClient()
  const unread = db.from('notifications').select('id', { count: 'exact', head: true })
    .eq('user_id', userId).eq('is_read', false)
  if (!limit) {
    const { count, error } = await unread
    if (error) throw new Error(formatAppError(error))
    return { unread: count ?? 0, more: false, rows: [] as Notice[] }
  }
  let query = db.from('notifications').select('id,type,title,body,metadata,is_read,created_at')
    .eq('user_id', userId).order('created_at', { ascending: false }).order('id', { ascending: false })
  if (filter === 'unread') query = query.eq('is_read', false)
  else if (filter === 'action') {
    const review = ['request', 'waitlist_joined', 'account_changed', 'failed', 'overdue']
    query = query.in('type', Object.entries(events)
      .filter(([type, spec]) => spec.severity === 'action' || review.includes(type)).map(([type]) => type))
  }
  else if (filter !== 'all') query = query.in('type', Object.entries(events)
    .filter(([, event]) => event.category === filter).map(([type]) => type))
  const [page, count] = await Promise.all([
    query.range(offset, offset + limit),
    unread,
  ])
  if (page.error || count.error) throw new Error(formatAppError(page.error || count.error))
  const found = (page.data ?? []) as Notice[]
  // Families with several students need to know which one a notice is about. Without names the notices still show.
  const students = pageRole === 'parent' ? [...new Set(found.flatMap(item => item.metadata?.delivery === 'in_app' ? item.metadata.child_id ?? [] : []))] : []
  const { data: children } = students.length ? await db.from('children').select('id,first_name').in('id', students) : { data: null }
  const names = new Map((children ?? []).map(child => [child.id, child.first_name]))
  const rows = found.map(item => {
    if (item.metadata?.delivery !== 'in_app') return item
    const spec = resolveEvent(item.type, pageRole)
    if (!spec) return item
    const context = [names.get(item.metadata.child_id), item.body, item.metadata.date && formatDateOnlyForDisplay(item.metadata.date), item.metadata.mark?.replaceAll('_', ' '), item.metadata.opening].filter(Boolean).join(' · ')
    return { ...item, title: spec.title, body: [context, spec.body].filter(Boolean).join('. ') }
  })
  return { rows: foldRepeats(rows.slice(0, limit)), more: rows.length > limit, unread: count.count ?? 0 }
}

export async function markRead(userId: string, id?: string | string[]) {
  let query = getSupabaseClient().from('notifications').update({ is_read: true })
    .eq('user_id', userId).eq('is_read', false)
  if (id) query = query.in('id', Array.isArray(id) ? id : [id])
  const { error } = await query
  if (error) throw new Error(formatAppError(error))
  window.dispatchEvent(new Event('inbox-updated'))
}

/** How many requests the Requests screen lists under To review. */
export async function fetchRequestCount(): Promise<number> {
  const { data, error } = await getSupabaseClient().rpc('count_instructor_requests')
  if (error || typeof data !== 'number') throw new Error(error ? formatAppError(error) : 'Request count unavailable')
  return data
}
