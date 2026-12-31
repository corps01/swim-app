import { events, resolveEvent } from '../../../supabase/functions/_shared/notificationEvents'
import type { BillingWorkspace } from '../billing'
import { formatDateOnlyForDisplay } from '../dateOnly'
import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'
import type { Booking, Payment } from './paypal'
import type { FamilySession, ScheduleRequest, SessionOutcome } from './schedule'

/** One family as this instructor may see it (migration 66). The server leaves out every other instructor's records. */
async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabaseClient().rpc(name, args)
  if (error) throw new Error(formatAppError(error))
  return data as T
}

export interface FamilyCourse {
  enrollment_id: string; class_id: string; name: string; status: 'active' | 'pending' | 'inactive'; one_time: boolean
  enrolled_at: string; timezone: string; weekly: { day: number; start: string }[]
}
export interface FamilyStudent {
  id: string; first_name: string; last_name: string; linked: boolean; date_of_birth: string | null; avatar_path: string | null; courses: FamilyCourse[]
}
export interface FamilyRecord {
  id: string; name: string | null
  /** False once no student has a current enrollment: contact details are no longer shared. */
  linked: boolean
  /** given_on is set when the details came with a booking request. */
  contacts: { id: string; name: string | null; phone: string | null; email: string | null; given_on: string | null }[]
  students: FamilyStudent[]; since: string | null; pending: number
}
export interface FamilyScheduleRow {
  child_id: string; student: string; class_id: string; course: string; timezone: string; base_date: string | null; base_start: string | null
  date: string; start: string | null; end: string | null; starts_at: string; one_time: boolean; moved: boolean; cancelled: boolean
  note: string | null; place: string | null; attendance: string | null; outcome: SessionOutcome | null
}
export interface FamilyBookingRequest {
  id: string; status: string; student: string; course: string; day: number; start: string; created_at: string; note: string | null; instructor_note: string | null
}
export interface FamilyBilling { bookings: Booking[]; payments: Payment[]; plans: BillingWorkspace[]; outcomes: SessionOutcome[] }
export interface FamilyPreview extends FamilyBilling {
  sessions: FamilySession[]; requests: ScheduleRequest[]
  courses: { enrollment_id: string; child_name: string; course_name: string; enrollment_status: string; location: string | null }[]
}
export interface FamilyMessage {
  id: string; type: string; title: string; body: string; created_at: string
  deliveries: { channel: string; status: string; updated_at: string }[]
}

export const fetchFamilyRecord = (parentId: string) => call<FamilyRecord>('get_family_record', { p_parent_id: parentId })
/** Up to 62 days of Sessions, cancellations and attendance. */
export const fetchFamilySchedule = (parentId: string, from: string, to: string) =>
  call<FamilyScheduleRow[]>('get_family_schedule', { p_parent_id: parentId, p_from: from, p_to: to })
export const fetchFamilyRequests = (parentId: string) =>
  call<{ changes: ScheduleRequest[]; bookings: FamilyBookingRequest[] }>('get_family_requests', { p_parent_id: parentId })
export const fetchFamilyBilling = (parentId: string) => call<FamilyBilling>('get_family_billing', { p_parent_id: parentId })
/** Read from the family's own functions, limited to this instructor. */
export const fetchFamilyPreview = (parentId: string) => call<FamilyPreview>('get_family_preview', { p_parent_id: parentId })
export const fetchStudentFamilies = (childIds: string[]) =>
  call<{ child_id: string; parent_id: string; name: string | null }[]>('get_student_families', { p_child_ids: childIds })

/** 30 messages at a time, newest first. */
export async function fetchFamilyMessages(parentId: string, before?: { at: string; id: string }) {
  const page = await call<{ more: boolean; rows: (FamilyMessage & { metadata: { delivery?: string; date?: string } | null })[] }>('get_family_messages',
    { p_parent_id: parentId, p_before: before?.at ?? null, p_before_id: before?.id ?? null })
  return { more: page.more, rows: page.rows.map((row): FamilyMessage => {
    // In-app alerts store only the subject; the family's inbox fills in the wording from the same list.
    const spec = row.metadata?.delivery === 'in_app' && row.type in events ? resolveEvent(row.type, 'parent') : undefined
    if (!spec) return row
    return { ...row, title: spec.title, body: [row.body, row.metadata?.date && formatDateOnlyForDisplay(row.metadata.date), spec.body].filter(Boolean).join(' · ') }
  }) }
}
