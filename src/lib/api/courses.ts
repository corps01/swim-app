import type { CoursePolicy } from './schedule'
import type { CoursePaymentSchedule, ResolvedCourseInvite, SwimCourse, SwimCourseInsert } from '../../types/course'
import { schedulePayloadForRpc } from './courseSchedule'
import { POOL_TIMEZONE_API_FALLBACK } from '../timeZone/pool'
import { formatAppError } from '../errors'
import { throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'
import { isDefaultPaymentSchedule, normalizePaymentTermsNote } from '../coursePaymentSchedule'

export type CourseStatus = 'draft' | 'open' | 'cancelled' | 'completed'
export type InstructorCourse = SwimCourse & { status: CourseStatus; is_public: boolean }

const CODE_LENGTH = 6
const COURSE_FIELDS = 'id, instructor_id, name, location, schedule_details, timezone, class_code, max_capacity, slot_interval_minutes, price, currency, payment_terms_notes, payment_schedule, course_type_id, course_type_name, status, is_public, created_at'

function courseWritePayload(input: SwimCourseInsert) {
  return {
    p_name: input.name.trim(),
    p_location: input.location?.trim() || null,
    p_timezone: input.timezone,
    p_price: input.price ?? null,
    p_currency: input.currency ?? 'USD',
    p_payment_terms_notes: input.payment_terms_notes?.trim() || null,
    p_payment_schedule: input.payment_schedule ?? null,
    p_course_type_id: input.course_type_id ?? null,
    p_max_capacity: input.max_capacity ?? null,
    p_schedule: schedulePayloadForRpc(input.schedule),
  }
}

/** Null when there is nothing beyond the price to show, including the untouched single payment older courses were saved with. */
export function parseCoursePaymentSchedule(value: unknown): CoursePaymentSchedule | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Record<string, unknown>
  if ((row.kind !== 'percent' && row.kind !== 'fixed') || !Array.isArray(row.stages)) return null
  const stages = row.stages.flatMap((raw) => {
    if (!raw || typeof raw !== 'object') return []
    const stage = raw as Record<string, unknown>
    if (typeof stage.name !== 'string' || typeof stage.value !== 'number' ||
      (stage.dueRule !== 'enrollment' && stage.dueRule !== 'course_start') || typeof stage.daysBefore !== 'number') return []
    return [{ name: stage.name, value: stage.value, dueRule: stage.dueRule as 'enrollment' | 'course_start', daysBefore: stage.daysBefore }]
  })
  if (stages.length !== row.stages.length || !stages.length || typeof row.totalAmount !== 'number' || typeof row.estimatedSessionCount !== 'number') return null
  const schedule: CoursePaymentSchedule = { kind: row.kind, totalAmount: row.totalAmount, estimatedSessionCount: row.estimatedSessionCount, stages }
  return isDefaultPaymentSchedule(schedule) ? null : schedule
}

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
    policy: row.policy && typeof row.policy === 'object' ? row.policy as CoursePolicy : null,
    courseId,
    instructorId,
    instructorName,
    courseName,
    courseTypeName: typeof row.course_type_name === 'string' ? row.course_type_name : null,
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
    paymentTermsNotes: normalizePaymentTermsNote(typeof row.payment_terms_notes === 'string' ? row.payment_terms_notes : null),
    paymentSchedule: parseCoursePaymentSchedule(row.payment_schedule),
    maxCapacity: nullableNumber(row.max_capacity),
    spotsLeft: nullableNumber(row.spots_left),
    status: row.status === 'full' || row.status === 'cancelled' || row.status === 'completed' || row.status === 'draft' ? row.status : 'open',
    ageMin: nullableNumber(row.age_min),
    ageMax: nullableNumber(row.age_max),
    waitlistEnabled: row.waitlist_enabled === true,
    bookingOpensAt: typeof row.booking_opens_at === 'string' ? row.booking_opens_at : null,
    bookingClosesAt: typeof row.booking_closes_at === 'string' ? row.booking_closes_at : null,
    timezone: typeof row.timezone === 'string' ? row.timezone : 'UTC',
  }
}

function parseSwimCourseRow(data: unknown): InstructorCourse | null {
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
    course_type_id: typeof row.course_type_id === 'string' ? row.course_type_id : null,
    course_type_name: typeof row.course_type_name === 'string' ? row.course_type_name : null,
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
    payment_terms_notes: normalizePaymentTermsNote(typeof row.payment_terms_notes === 'string' ? row.payment_terms_notes : null),
    payment_schedule: parseCoursePaymentSchedule(row.payment_schedule),
    status: row.status === 'draft' || row.status === 'cancelled' || row.status === 'completed' ? row.status : 'open',
    is_public: row.is_public === true,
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

export async function fetchInstructorCourse(courseId: string): Promise<InstructorCourse | null> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('classes')
    .select(COURSE_FIELDS)
    .eq('id', courseId)
    .maybeSingle()

  throwIfSupabaseError(error)
  if (!data) return null
  return parseSwimCourseRow(data)
}

export async function fetchInstructorCourses(instructorId: string): Promise<InstructorCourse[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('classes')
    .select(COURSE_FIELDS)
    .eq('instructor_id', instructorId)
    .order('created_at', { ascending: false })

  throwIfSupabaseError(error)
  return (data ?? []).map((row) => parseSwimCourseRow(row)).filter((item): item is InstructorCourse => item !== null)
}

/** Creates course + schedule rules and pricing atomically via RPC. */
export async function createInstructorCourse(
  _instructorId: string,
  input: SwimCourseInsert,
): Promise<SwimCourse> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase.rpc('create_class_with_course_type', courseWritePayload(input))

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
  const { data, error } = await supabase.rpc('update_class_with_course_type', {
    p_class_id: courseId,
    ...courseWritePayload(input),
  })

  if (error) throw new Error(formatAppError(error))
  const parsed = parseSwimCourseRow(data)
  if (!parsed) {
    throw new Error('Could not update course. Please try again.')
  }

  return parsed
}
