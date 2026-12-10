import type { ResolvedCourseInvite, SwimCourse, SwimCourseInsert } from '../../types/course'
import { schedulePayloadForRpc } from './courseSchedule'
import { POOL_TIMEZONE_API_FALLBACK } from '../timeZone/pool'
import { formatAppError } from '../errors'
import { throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'

const CODE_LENGTH = 6

function nullableNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string' || !value.trim()) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function parseResolvedCourse(data: unknown): ResolvedCourseInvite | null {
  if (!data || typeof data !== 'object') return null
  const row = data as Record<string, unknown>
  const courseId = row.id
  const instructorId = row.instructor_id
  const courseName = row.name
  const courseCode = row.class_code
  const instructorName = row.instructor_name
  const location = row.location
  const scheduleDetails = row.schedule_details
  if (
    typeof courseId !== 'string' ||
    typeof instructorId !== 'string' ||
    typeof courseName !== 'string' ||
    typeof courseCode !== 'string' ||
    typeof instructorName !== 'string'
  ) {
    return null
  }
  return {
    courseId,
    instructorId,
    instructorName,
    courseName,
    courseCode,
    location: typeof location === 'string' ? location : location === null ? null : null,
    scheduleDetails:
      typeof scheduleDetails === 'string'
        ? scheduleDetails
        : scheduleDetails === null
          ? null
          : null,
    price: nullableNumber(row.price),
    currency: typeof row.currency === 'string' ? row.currency : 'USD',
    paymentTermsNotes: typeof row.payment_terms_notes === 'string' ? row.payment_terms_notes : null,
    maxCapacity: nullableNumber(row.max_capacity),
    spotsLeft: nullableNumber(row.spots_left),
    status: row.status === 'full' || row.status === 'cancelled' || row.status === 'completed' || row.status === 'draft' ? row.status : 'open',
    ageMin: nullableNumber(row.age_min),
    ageMax: nullableNumber(row.age_max),
    waitlistEnabled: row.waitlist_enabled === true,
  }
}

function parseSwimCourseRow(data: unknown): SwimCourse | null {
  if (!data || typeof data !== 'object') return null
  const row = data as Record<string, unknown>
  const id = row.id
  const instructor_id = row.instructor_id
  const name = row.name
  const courseCode = row.class_code
  const created_at = row.created_at
  if (
    typeof id !== 'string' ||
    typeof instructor_id !== 'string' ||
    typeof name !== 'string' ||
    typeof courseCode !== 'string' ||
    typeof created_at !== 'string'
  ) {
    return null
  }
  return {
    id,
    instructor_id,
    name,
    location: typeof row.location === 'string' ? row.location : null,
    schedule_details: typeof row.schedule_details === 'string' ? row.schedule_details : null,
    timezone:
      typeof row.timezone === 'string' && row.timezone.trim()
        ? row.timezone
        : POOL_TIMEZONE_API_FALLBACK,
    courseCode,
    max_capacity: nullableNumber(row.max_capacity),
    slot_interval_minutes: nullableNumber(row.slot_interval_minutes),
    price: nullableNumber(row.price),
    currency: typeof row.currency === 'string' ? row.currency : 'USD',
    payment_terms_notes: typeof row.payment_terms_notes === 'string' ? row.payment_terms_notes : null,
    created_at,
  }
}

/** Resolve a 6-character course code via SECURITY DEFINER RPC (no broad courses SELECT). */
export async function resolveCourseByCode(rawCode: string): Promise<ResolvedCourseInvite | null> {
  const normalized = rawCode.trim().toUpperCase()
  if (normalized.length !== CODE_LENGTH) return null

  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('get_class_by_code', { p_code: normalized })
  if (error) throw new Error(formatAppError(error))
  return parseResolvedCourse(data)
}

export async function fetchInstructorCourse(courseId: string): Promise<SwimCourse | null> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('classes')
    .select(
      'id, instructor_id, name, location, schedule_details, timezone, class_code, max_capacity, slot_interval_minutes, price, currency, payment_terms_notes, created_at',
    )
    .eq('id', courseId)
    .maybeSingle()

  throwIfSupabaseError(error)
  if (!data) return null
  return parseSwimCourseRow(data)
}

export async function fetchInstructorCourses(instructorId: string): Promise<SwimCourse[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('classes')
    .select(
      'id, instructor_id, name, location, schedule_details, timezone, class_code, max_capacity, slot_interval_minutes, price, currency, payment_terms_notes, created_at',
    )
    .eq('instructor_id', instructorId)
    .order('created_at', { ascending: false })

  throwIfSupabaseError(error)
  return (data ?? []).map((row) => parseSwimCourseRow(row)).filter((item): item is SwimCourse => item !== null)
}

/** Creates course + schedule rules and pricing atomically via RPC. */
export async function createInstructorCourse(
  _instructorId: string,
  input: SwimCourseInsert,
): Promise<SwimCourse> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('create_class_with_pricing', {
    p_name: input.name.trim(),
    p_location: input.location?.trim() || null,
    p_timezone: input.timezone,
    p_price: input.price ?? null,
    p_currency: input.currency ?? 'USD',
    p_payment_terms_notes: input.payment_terms_notes?.trim() || null,
    p_max_capacity: input.max_capacity ?? null,
    p_schedule: schedulePayloadForRpc(input.schedule),
  })

  if (error) throw new Error(formatAppError(error))
  const parsed = parseSwimCourseRow(data)
  if (!parsed) {
    throw new Error('Could not create course. Please try again.')
  }

  return parsed
}

export async function updateInstructorCourseWithSchedule(
  courseId: string,
  input: SwimCourseInsert,
): Promise<SwimCourse> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('update_class_with_pricing', {
    p_class_id: courseId,
    p_name: input.name.trim(),
    p_location: input.location?.trim() || null,
    p_timezone: input.timezone,
    p_price: input.price ?? null,
    p_currency: input.currency ?? 'USD',
    p_payment_terms_notes: input.payment_terms_notes?.trim() || null,
    p_max_capacity: input.max_capacity ?? null,
    p_schedule: schedulePayloadForRpc(input.schedule),
  })

  if (error) throw new Error(formatAppError(error))
  const parsed = parseSwimCourseRow(data)
  if (!parsed) {
    throw new Error('Could not update course. Please try again.')
  }

  return parsed
}
