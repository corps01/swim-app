import type { ChildInstructorStatus } from '../../types/database'
import { normalizeClock, parseSlotInterval, type SessionSlotAssignment } from '../courseSchedule'
import { assignmentForWeekday, fetchSlotAssignments } from './courseSlots'
import { throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'
import { POOL_TIMEZONE_API_FALLBACK } from '../timeZone/pool'
import { isoWeekdayFromDateKey } from '../timeZone/calendar'
import { normalizePaymentTermsNote } from '../coursePaymentSchedule'
import type { CoursePaymentSchedule } from '../../types/course'
import { parseCoursePaymentSchedule } from './courses'
import { getChildPhotoUrl } from './children'

export interface SessionDeckSwimmer {
  childId: string
  firstName: string
  lastName: string
  dateOfBirth: string | null
  notes: string
  parentId: string | null
  parentName: string
  parentPhone: string | null
  enrollmentStatus: ChildInstructorStatus
  hasFormAlert: boolean
  slotStartTime: string | null
  slotIntervalMinutes: number | null
  slotAssignments: SessionSlotAssignment[]
  avatarUrl: string | null
}

export interface SessionDeckCourseMeta {
  id: string
  name: string
  courseTypeName: string | null
  location: string | null
  scheduleDetails: string | null
  courseCode: string
  timezone: string
  slotIntervalMinutes: number | null
  maxCapacity: number | null
  price: number | null
  currency: string
  paymentTermsNotes: string | null
  paymentSchedule: CoursePaymentSchedule | null
}

export async function fetchSessionDeckSwimmers(
  courseId: string,
  dateKey?: string | null,
  /** The students booked in one Session, including any who left the course since. */
  booked?: string[],
): Promise<SessionDeckSwimmer[]> {
  const supabase = getSupabaseClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  throwIfSupabaseError(authError)
  if (!user) throw new Error('You must be signed in.')

  const instructorId = user.id

  const enrollments = supabase
    .from('child_instructor_relationships')
    .select('child_id, status, slot_start_time')
    .eq('instructor_id', instructorId)
    .eq('class_id', courseId)
  const { data: links, error: linksError } = await (booked ? enrollments.in('child_id', booked) : enrollments.in('status', ['active', 'pending']))

  throwIfSupabaseError(linksError)
  if (!links?.length) return []

  const childIds = links.map((row) => row.child_id)
  const statusByChild = new Map(links.map((row) => [row.child_id, row.status as ChildInstructorStatus]))
  const assignmentsByChild = await fetchSlotAssignments([courseId], childIds)
  const weekday = dateKey ? isoWeekdayFromDateKey(dateKey) : null
  const slotByChild = new Map(
    childIds.map((childId) => {
      const assignments = assignmentsByChild.get(`${childId}:${courseId}`) ?? []
      const forDay = weekday != null ? assignmentForWeekday(assignments, weekday) : assignments[0]
      return [
        childId,
        forDay?.slotStartTime ??
          normalizeClock(
            typeof links.find((row) => row.child_id === childId)?.slot_start_time === 'string'
              ? (links.find((row) => row.child_id === childId)?.slot_start_time as string)
              : null,
          ),
      ]
    }),
  )

  const { data: courseRow } = await supabase
    .from('classes')
    .select('slot_interval_minutes, price, currency, payment_terms_notes')
    .eq('id', courseId)
    .maybeSingle()
  const slotIntervalMinutes = parseSlotInterval(courseRow?.slot_interval_minutes)

  const { data: children, error: childrenError } = await supabase
    .from('children')
    .select('id, first_name, last_name, date_of_birth, notes, avatar_path')
    .in('id', childIds)

  throwIfSupabaseError(childrenError)

  const { data: parentLinks, error: parentLinksError } = await supabase
    .from('parent_child_relationships')
    .select('child_id, parent_id')
    .in('child_id', childIds)

  throwIfSupabaseError(parentLinksError)

  const parentIds = [...new Set((parentLinks ?? []).map((row) => row.parent_id))]
  const parentProfileById = new Map<string, { id: string; name: string; phone: string | null }>()

  if (parentIds.length > 0) {
    const { data: parents, error: parentsError } = await supabase
      .from('profiles')
      .select('id, full_name, phone')
      .in('id', parentIds)

    throwIfSupabaseError(parentsError)
    for (const parent of parents ?? []) {
      parentProfileById.set(parent.id, {
        id: parent.id,
        name: parent.full_name,
        phone: parent.phone ?? null,
      })
    }
  }

  const parentByChild = new Map<string, { id: string; name: string; phone: string | null }>()
  for (const row of parentLinks ?? []) {
    const profile = parentProfileById.get(row.parent_id)
    if (profile) parentByChild.set(row.child_id, profile)
  }

  return (await Promise.all((children ?? [])
    .map(async (child) => {
      const status = statusByChild.get(child.id) ?? 'active'
      const parent = parentByChild.get(child.id)
      const notes = (child.notes ?? '').trim()
      return {
        childId: child.id,
        firstName: child.first_name,
        lastName: child.last_name,
        dateOfBirth: typeof child.date_of_birth === 'string' ? child.date_of_birth : null,
        notes,
        parentId: parent?.id ?? null,
        parentName: parent?.name ?? 'Parent',
        parentPhone: parent?.phone ?? null,
        enrollmentStatus: status,
        hasFormAlert: status !== 'active',
        slotStartTime: slotByChild.get(child.id) ?? null,
        slotIntervalMinutes,
        slotAssignments: assignmentsByChild.get(`${child.id}:${courseId}`) ?? [],
        avatarUrl: await getChildPhotoUrl(child.avatar_path),
      }
    })))
    .sort((a, b) => {
      if (a.slotStartTime && b.slotStartTime) return a.slotStartTime.localeCompare(b.slotStartTime)
      if (a.slotStartTime) return -1
      if (b.slotStartTime) return 1
      return a.firstName.localeCompare(b.firstName)
    })
}

export async function fetchSessionDeckCourse(courseId: string): Promise<SessionDeckCourseMeta | null> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('classes')
    .select('id, name, course_type_name, location, schedule_details, class_code, timezone, slot_interval_minutes, max_capacity, price, currency, payment_terms_notes, payment_schedule')
    .eq('id', courseId)
    .maybeSingle()

  throwIfSupabaseError(error)
  if (!data) return null
  return {
    id: data.id,
    name: data.name,
    courseTypeName: typeof data.course_type_name === 'string' ? data.course_type_name : null,
    location: data.location,
    scheduleDetails: data.schedule_details,
    courseCode: data.class_code,
    timezone: typeof data.timezone === 'string' && data.timezone ? data.timezone : POOL_TIMEZONE_API_FALLBACK,
    slotIntervalMinutes: parseSlotInterval(data.slot_interval_minutes),
    maxCapacity: typeof data.max_capacity === 'number' ? data.max_capacity : null,
    price: typeof data.price === 'number' ? data.price : null,
    currency: typeof data.currency === 'string' && data.currency ? data.currency : 'USD',
    paymentTermsNotes: normalizePaymentTermsNote(typeof data.payment_terms_notes === 'string' ? data.payment_terms_notes : null),
    paymentSchedule: parseCoursePaymentSchedule(data.payment_schedule),
  }
}

export async function fetchSwimmerDateOfBirth(childId: string): Promise<string | null> {
  const { data, error } = await getSupabaseClient().from('children').select('date_of_birth').eq('id', childId).maybeSingle()
  throwIfSupabaseError(error)
  return typeof data?.date_of_birth === 'string' ? data.date_of_birth : null
}
