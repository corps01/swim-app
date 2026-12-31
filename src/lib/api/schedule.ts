import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'

/** Every dated Session, request, move and cancellation goes through these server functions (migrations 62–64). */
async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await getSupabaseClient().rpc(name, args)
  if (error) throw new Error(formatAppError(error))
  return data as T
}

export type ScheduleKind = 'one_time' | 'block' | 'weekly' | 'reschedule'
export type RequestStatus = 'pending' | 'approved' | 'declined' | 'withdrawn'
export type ProblemReason = 'not_found' | 'past' | 'cancelled' | 'closed' | 'age' | 'already_booked' | 'overlap' | 'full' | 'reserved'
  | 'original_changed' | 'unavailable' | 'deadline' | 'already_requested' | 'not_listed' | 'midnight' | 'occupied' | 'session_changed'
export type OutcomeKind = 'none' | 'credit' | 'fee' | 'refund' | 'review'

/** Names one Session for good: where the weekly schedule first put it. A move changes date and start, never these. */
export interface SessionKey { classId: string; baseDate: string; baseStart: string }

export interface LocationCard {
  id: string; name: string; city: string | null; neighborhood: string | null; pool_type: string | null
  /** Missing keys are visible only after booking. */
  address?: string | null; lat?: number | null; lng?: number | null; map_url?: string | null
  parking?: string | null; directions?: string | null; what_to_bring?: string | null
}
export interface CoursePolicy {
  id: string; version: number; cutoff_hours: number; currency: string
  on_time: OutcomeKind; on_time_amount: number | null
  late: OutcomeKind; late_amount: number | null
  no_show: OutcomeKind; no_show_amount: number | null
}
export interface FamilySession {
  child_id: string; student: string; class_id: string; course: string; instructor_id: string; instructor: string
  base_date: string; base_start: string; date: string; start: string; end: string; starts_at: string; ends_at: string; timezone: string
  one_time: boolean; moved: boolean; cancelled: boolean; note: string | null; place: string | null; location: LocationCard | null
  /** Last moment to ask for another time, or to cancel on time. */
  change_by: string; policy: CoursePolicy; pending_request: string | null
}
export interface SessionOpening {
  base_date: string; base_start: string; date: string; start: string; end: string; starts_at: string; ends_at: string; timezone: string
  place: string | null; location: LocationCard | null; open: number; problem: ProblemReason | null
}
export interface InstructorSession {
  class_id: string; course: string; rule_id: string; base_date: string; base_start: string; date: string; start: string; end: string
  starts_at: string; ends_at: string; timezone: string; facility_id: string | null; place: string | null
  capacity: number | null; open: number | null; held: number; moved: boolean; cancelled: boolean; blocked: boolean; note: string | null
  students: { id: string; first_name: string; last_name: string; one_time: boolean; parent_id: string | null; parent_name: string | null }[]
}
export interface SessionCard {
  class_id: string; course: string; base_date: string; base_start: string; date: string; start: string; end: string; starts_at: string; ends_at: string
  timezone: string; moved: boolean; cancelled: boolean; note: string | null; location: string | null; facility_id: string | null
}
/** One change. Use date for a dated Session or day (1–7) for a weekly time. A block also has from, until and skip. */
export interface ScheduleItem {
  child: string; class: string; start: string; date?: string; day?: number
  from?: string; until?: string; skip?: string[]
  from_class?: string; from_date?: string; from_start?: string; from_day?: number
  /** Expected price for a first weekly enrollment, and the policy id shown to the family. */
  price?: number; policy?: string
}
export interface WeeklyCard { course: string; day: number; start: string; from?: string; until?: string; timezone: string; location: string | null }
export interface DescribedItem extends Omit<ScheduleItem, 'policy'> {
  student: string; student_name: string; course: string; timezone: string; minutes?: number; currency: string; policy: CoursePolicy
  after: SessionCard | WeeklyCard; before?: SessionCard | WeeklyCard
}
export interface ScheduleProblem { item: number; reason: ProblemReason; message?: string }
export interface SchedulePreview { items: DescribedItem[]; problems: ScheduleProblem[] }
export interface ScheduleRequest {
  id: string; kind: ScheduleKind; status: RequestStatus; note: string | null; instructor_note: string | null; conflict: ScheduleProblem[] | null
  created_at: string; decided_at: string | null; parent_id: string; family: string; instructor: string
  items: (DescribedItem & { id: string; booking_id: string | null })[]
}
export interface MovePreview {
  status: 'preview' | 'moved' | 'conflict'; before: SessionCard; after: SessionCard; capacity: number | null
  students: { id: string; name: string }[]
  problems: { reason: ProblemReason; student?: string; course?: string }[]
  /** Not blocking: the instructor already teaches these courses at that time. */
  warnings: { reason: 'teaching'; course: string }[]
}
export type SessionAccess =
  | { status: 'unavailable' | 'none' | 'ended' } | { status: 'locked'; opens_at: string }
  | { status: 'open'; gate_code: string | null; entry_instructions: string | null; closes_at: string }
export type BillingState = 'recorded' | 'needs_review' | 'ready' | 'sending' | 'refunded' | 'failed' | 'voided' | 'settled'
export interface SessionOutcome {
  id: string; class_id: string; course: string; child_id: string; student: string; base_date: string; base_start: string; date: string; starts_at: string; timezone: string
  kind: 'cancelled' | 'no_show'; timing: 'on_time' | 'late' | null; reason: string | null; by: 'parent' | 'instructor'; created_at: string
  outcome: OutcomeKind; amount: number | null; currency: string; corrected_at: string | null; rebooked_at: string | null; correction_note: string | null; policy: CoursePolicy
  billing: { id: string; kind: OutcomeKind; state: BillingState; amount: number | null; currency: string; note: string | null; before_review: BillingState | null; payment_id: string | null; enrollment_id: string } | null
}
export interface CancelPreview {
  status: 'preview'; timing: 'on_time' | 'late' | null; outcome: OutcomeKind; amount: number | null; currency: string; deadline: string; policy: CoursePolicy; session: SessionCard
}

export const fetchFamilySessions = (from: string, to: string) => call<FamilySession[]>('get_family_sessions', { p_from: from, p_to: to })
/** Openings in one course, up to 62 days. `problem` says why this student cannot take one. */
export const fetchSessionOpenings = (classId: string, childId: string | null, from: string, to: string) =>
  call<SessionOpening[]>('get_session_openings', { p_class_id: classId, p_child_id: childId, p_from: from, p_to: to })
/** The instructor's authoritative schedule, up to 62 days. */
export const fetchInstructorSessions = (from: string, to: string, classId?: string) =>
  call<InstructorSession[]>('get_instructor_sessions', { p_from: from, p_to: to, p_class_id: classId ?? null })

/** Runs the real rules without saving. An empty problems list means it would succeed now. */
export const previewScheduleChange = (kind: ScheduleKind, items: ScheduleItem[]) =>
  call<SchedulePreview>('preview_schedule_change', { p_kind: kind, p_items: items })
/** Families create a request to review; instructors change the schedule at once. Reuse `key` when retrying the same submission. */
export const submitScheduleChange = (input: { key: string; kind: ScheduleKind; items: ScheduleItem[]; note?: string; accepted?: boolean }) =>
  call<{ id: string; status: RequestStatus } | ({ status: 'conflict' } & SchedulePreview)>('submit_schedule_change',
    { p_key: input.key, p_kind: input.kind, p_items: input.items, p_note: input.note ?? null, p_accepted: input.accepted ?? false })
export const reviewScheduleRequest = (id: string, action: 'approve' | 'decline', note?: string) =>
  call<{ id: string; status: RequestStatus } | { id: string; status: 'conflict'; problems: ScheduleProblem[] }>('review_schedule_request', { p_id: id, p_action: action, p_note: note ?? null })
export const withdrawScheduleRequest = (id: string) => call<{ id: string; status: RequestStatus }>('withdraw_schedule_request', { p_id: id })
export const fetchMyScheduleRequests = () => call<ScheduleRequest[]>('get_my_schedule_requests')
export const fetchInstructorScheduleRequests = (pendingOnly = true) => call<ScheduleRequest[]>('get_instructor_schedule_requests', { p_pending: pendingOnly })

/** Move one occurrence for everyone in it. `preview` changes nothing. */
export const moveSession = (session: SessionKey, to: { date: string; start: string; locationId?: string | null; note?: string }, preview: boolean) =>
  call<MovePreview>('move_session', { p_class_id: session.classId, p_date: session.baseDate, p_start: session.baseStart, p_new_date: to.date, p_new_start: to.start,
    p_location_id: to.locationId ?? null, p_note: to.note ?? null, p_preview: preview })
export const enrollLinkedStudent = (classId: string, childId: string) => call<void>('enroll_linked_student', { p_class_id: classId, p_child_id: childId })

/** Entry details. Never store the result: ask again each time the screen opens. */
export const fetchSessionAccess = (session: SessionKey, childId: string) =>
  call<SessionAccess>('get_session_access', { p_class_id: session.classId, p_child_id: childId, p_date: session.baseDate, p_start: session.baseStart })

export const fetchCoursePolicy = (classId: string) => call<CoursePolicy>('get_course_policy', { p_class_id: classId })
export const saveCoursePolicy = (classId: string, policy: Omit<CoursePolicy, 'id' | 'version' | 'currency'>) =>
  call<CoursePolicy>('set_course_policy', { p_class_id: classId, p_cutoff_hours: policy.cutoff_hours, p_on_time: policy.on_time, p_on_time_amount: policy.on_time_amount,
    p_late: policy.late, p_late_amount: policy.late_amount, p_no_show: policy.no_show, p_no_show_amount: policy.no_show_amount })

const cancelArgs = (session: SessionKey, childId: string) => ({ p_class_id: session.classId, p_child_id: childId, p_date: session.baseDate, p_start: session.baseStart })
export const previewCancellation = (session: SessionKey, childId: string) => call<CancelPreview>('cancel_session_booking', { ...cancelArgs(session, childId), p_preview: true })
/** Cancels one student's Session. Repeating it returns the same record. */
export const cancelSessionBooking = (session: SessionKey, childId: string, reason?: string) =>
  call<SessionOutcome>('cancel_session_booking', { ...cancelArgs(session, childId), p_reason: reason ?? null })
export const markNoShow = (session: SessionKey, childId: string, reason?: string) => call<SessionOutcome>('mark_no_show', { ...cancelArgs(session, childId), p_reason: reason ?? null })
export const correctNoShow = (id: string, note: string, mark?: 'present' | 'absent') => call<SessionOutcome>('correct_no_show', { p_outcome_id: id, p_note: note, p_mark: mark ?? null })
export const fetchSessionOutcomes = (range: { from?: string; to?: string; childId?: string } = {}) =>
  call<SessionOutcome[]>('get_session_outcomes', { p_from: range.from ?? null, p_to: range.to ?? null, p_child_id: range.childId ?? null })
export const fetchBillingReviews = () => call<SessionOutcome[]>('get_billing_reviews')
export const settleBillingReview = (id: string, note: string) => call<SessionOutcome>('settle_billing_review', { p_id: id, p_note: note })
