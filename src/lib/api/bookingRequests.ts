import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'

export interface PublicFacility {
  id: string
  name: string
  address: string | null
  neighborhood: string | null
  pool_type: 'indoor' | 'outdoor' | null
  access_type: 'public' | 'private' | null
  notes: string | null
}

export interface PublicOfferingSlot {
  id: string
  day: number
  window_start: string
  window_end: string
  start: string
  duration_minutes: number | null
  capacity: number
  remaining_spots: number
}

export interface PublicOffering {
  id: string
  name: string
  course_type: string | null
  format: 'Private' | 'Group' | 'Semi-Private'
  level: string | null
  duration_minutes: number
  rate: number | null
  currency: string
  facility_id: string | null
  location: string | null
  slots: PublicOfferingSlot[]
}

export interface PublicInstructorOfferings {
  facilities: PublicFacility[]
  courses: PublicOffering[]
}

export interface InstructorBookingRequest {
  id: string
  status: 'waitlisted' | 'pending_review' | 'approved' | 'declined' | 'enrolled'
  parent_name: string
  parent_email: string
  parent_phone: string | null
  swimmer_id: string | null
  swimmer_name: string
  swimmer_age: number | null
  course_id: string
  course_name: string
  course_type: string | null
  day_of_week: number
  slot_start_time: string
  duration_minutes: number
  facility_id: string | null
  facility_name: string | null
  parent_note: string | null
  waivers_acknowledged: Record<string, boolean>
  instructor_note: string | null
  payment_status: 'unpaid' | 'pending_paypal' | 'paid' | 'failed' | 'refunded'
  created_at: string
}

export async function fetchPublicInstructorOfferings(instructorId: string): Promise<PublicInstructorOfferings | null> {
  const { data, error } = await getSupabaseClient().rpc('get_public_instructor_offerings', { p_instructor_id: instructorId })
  if (error) throw new Error(formatAppError(error))
  return data as PublicInstructorOfferings | null
}

export async function createBookingRequest(input: {
  courseId: string; slotId: string; slotStart: string; swimmerId: string; price: number; accepted: boolean
}): Promise<{ id: string; status: string }> {
  const { data, error } = await getSupabaseClient().rpc('request_course_booking', {
    p_course: input.courseId, p_rule: input.slotId, p_time: input.slotStart,
    p_student: input.swimmerId, p_expected_price: input.price, p_accepted: input.accepted,
  })
  if (error) throw new Error(formatAppError(error))
  return data
}

export interface OpenBooking {
  id: string
  status: 'pending_review' | 'approved' | 'enrolled'
  payment_status: string
  swimmer_id: string | null
  swimmer_name: string
  day_of_week: number
  slot_start_time: string
  details: { course: string; instructor?: string; price: number }
}

/** A family's requests that still need the instructor's answer or a payment. */
export async function fetchOpenBookings(userId: string): Promise<OpenBooking[]> {
  const { data, error } = await getSupabaseClient().from('booking_requests')
    .select('id,status,payment_status,swimmer_id,swimmer_name,day_of_week,slot_start_time,details')
    .eq('parent_user_id', userId).in('status', ['pending_review', 'approved', 'enrolled'])
    .order('created_at', { ascending: false }).order('id').limit(100)
  if (error) throw new Error(formatAppError(error))
  return (data as unknown as OpenBooking[]).filter(row => row.status === 'pending_review'
    || (row.details.price > 0 && !['paid', 'refunded'].includes(row.payment_status)))
}

let subscriptionId = 0

export function watchBookings(userId: string, instructor: boolean, refresh: () => void) {
  const db = getSupabaseClient()
  const owner = instructor ? 'instructor_id' : 'parent_user_id'
  const channel = db.channel('bookings-' + ++subscriptionId).on('postgres_changes', {
    event: '*', schema: 'public', table: 'booking_requests', filter: owner + '=eq.' + userId,
  }, refresh).subscribe(status => { if (status === 'SUBSCRIBED') refresh() })
  return () => { void db.removeChannel(channel) }
}

export async function fetchInstructorBookingRequests(): Promise<InstructorBookingRequest[]> {
  const { data, error } = await getSupabaseClient().rpc('get_instructor_booking_requests')
  if (error) throw new Error(formatAppError(error))
  // Waitlisted requests are managed on the course queue until the family accepts an offer.
  return ((data ?? []) as InstructorBookingRequest[]).filter(row => row.status !== 'waitlisted')
}

export async function reviewBookingRequest(input: {
  requestId: string
  action: 'approve' | 'decline'
  instructorNote?: string
}): Promise<{ id: string; status: 'waitlisted' | 'approved' | 'declined'; enrollment_id?: string }> {
  const { data, error } = await getSupabaseClient().rpc('review_booking_request', {
    p_request_id: input.requestId,
    p_action: input.action,
    p_instructor_note: input.instructorNote ?? null,
  })
  if (error) throw new Error(formatAppError(error))
  return data as { id: string; status: 'waitlisted' | 'approved' | 'declined'; enrollment_id?: string }
}

export async function setFacilityDiscoveryVisibility(facilityId: string, isPublic: boolean): Promise<void> {
  const { error } = await getSupabaseClient().rpc('set_facility_discovery_visibility', {
    p_facility_id: facilityId,
    p_is_public: isPublic,
  })
  if (error) throw new Error(formatAppError(error))
}

export async function setCourseDiscoveryVisibility(input: {
  courseId: string
  isPublic: boolean
  facilityId?: string | null
}): Promise<void> {
  const { error } = await getSupabaseClient().rpc('set_course_discovery_visibility', {
    p_course_id: input.courseId,
    p_is_public: input.isPublic,
    p_facility_id: input.facilityId ?? null,
  })
  if (error) throw new Error(formatAppError(error))
}

export async function fetchPendingBookingCount(instructorId: string): Promise<number> {
  const { count, error } = await getSupabaseClient().from('booking_requests')
    .select('id', { count: 'exact', head: true })
    .eq('instructor_id', instructorId).eq('status', 'pending_review')
  if (error || count === null) throw new Error(error ? formatAppError(error) : 'Booking count unavailable')
  return count
}
