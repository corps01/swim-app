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

export interface BookingRequestInput {
  instructorId: string
  courseId: string
  slotId: string
  facilityId: string | null
  dayOfWeek: number
  slotStart: string
  swimmerId: string | null
  parentName: string
  parentEmail: string
  parentPhone?: string
  bookingPermissionGranted: boolean
  swimmerName: string
  swimmerAge?: number | null
  parentNote?: string
  policyAccepted: boolean
}

export interface InstructorBookingRequest {
  id: string
  status: 'pending_review' | 'approved' | 'declined' | 'enrolled'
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

export async function createBookingRequest(input: BookingRequestInput): Promise<{ id: string; status: 'pending_review' | 'approved'; created_at: string }> {
  const { data, error } = await getSupabaseClient().rpc('create_booking_request', {
    p_instructor_id: input.instructorId,
    p_course_id: input.courseId,
    p_slot_id: input.slotId,
    p_facility_id: input.facilityId,
    p_day_of_week: input.dayOfWeek,
    p_slot_start: input.slotStart,
    p_swimmer_id: input.swimmerId,
    p_parent_name: input.parentName,
    p_parent_email: input.parentEmail,
    p_parent_phone: input.parentPhone ?? null,
    p_booking_permission_granted: input.bookingPermissionGranted,
    p_swimmer_name: input.swimmerName,
    p_swimmer_age: input.swimmerAge ?? null,
    p_parent_note: input.parentNote ?? null,
    p_waivers_acknowledged: {booking_policy_v1: input.policyAccepted},
  })
  if (error) throw new Error(formatAppError(error))
  return data as { id: string; status: 'pending_review' | 'approved'; created_at: string }
}

export async function fetchInstructorBookingRequests(): Promise<InstructorBookingRequest[]> {
  const { data, error } = await getSupabaseClient().rpc('get_instructor_booking_requests')
  if (error) throw new Error(formatAppError(error))
  return (data ?? []) as InstructorBookingRequest[]
}

export async function reviewBookingRequest(input: {
  requestId: string
  action: 'approve' | 'decline'
  instructorNote?: string
}): Promise<{ id: string; status: 'approved' | 'declined'; enrollment_id?: string }> {
  const { data, error } = await getSupabaseClient().rpc('review_booking_request', {
    p_request_id: input.requestId,
    p_action: input.action,
    p_instructor_note: input.instructorNote ?? null,
  })
  if (error) throw new Error(formatAppError(error))
  return data as { id: string; status: 'approved' | 'declined'; enrollment_id?: string }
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
