import type { ChildInstructorStatus } from '../../types/database'
import { normalizeClock, parseSlotInterval, type SessionSlotAssignment } from '../courseSchedule'
import { assignmentForWeekday, fetchSlotAssignments } from './courseSlots'
import { throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'
import { POOL_TIMEZONE_API_FALLBACK } from '../timeZone/pool'
import { isoWeekdayFromDateKey } from '../timeZone/calendar'

export interface SessionDeckSwimmer {
  childId: string
  firstName: string
  lastName: string
  dateOfBirth: string | null
  notes: string
  parentName: string
  parentPhone: string | null
  enrollmentStatus: ChildInstructorStatus
  hasFormAlert: boolean
  slotStartTime: string | null
  slotIntervalMinutes: number | null
  slotAssignments: SessionSlotAssignment[]
}

export interface SessionDeckCourseMeta {
  id: string
  name: string
  location: string | null
  scheduleDetails: string | null
  courseCode: string
  timezone: string
  slotIntervalMinutes: number | null
  maxCapacity: number | null
  price: number | null
  currency: string
  paymentTermsNotes: string | null
}

export async function fetchSessionDeckSwimmers(
  courseId: string,
  dateKey?: string | null,
): Promise<SessionDeckSwimmer[]> {
  const supabase = getSupabaseClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  throwIfSupabaseError(authError)
  if (!user) throw new Error('You must be signed in.')

  const instructorId = user.id

  const { data: links, error: linksError } = await supabase
    .from('child_instructor_relationships')
    .select('child_id, status, slot_start_time')
    .eq('instructor_id', instructorId)
    .eq('class_id', courseId)
    .in('status', ['active', 'pending'])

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
    .select('id, first_name, last_name, date_of_birth, notes')
    .in('id', childIds)

  throwIfSupabaseError(childrenError)

  const { data: parentLinks, error: parentLinksError } = await supabase
    .from('parent_child_relationships')
    .select('child_id, parent_id')
    .in('child_id', childIds)

  throwIfSupabaseError(parentLinksError)

  const parentIds = [...new Set((parentLinks ?? []).map((row) => row.parent_id))]
  const parentProfileById = new Map<string, { name: string; phone: string | null }>()

  if (parentIds.length > 0) {
    const { data: parents, error: parentsError } = await supabase
      .from('profiles')
      .select('id, full_name, phone')
      .in('id', parentIds)

    throwIfSupabaseError(parentsError)
    for (const parent of parents ?? []) {
      parentProfileById.set(parent.id, {
        name: parent.full_name,
        phone: parent.phone ?? null,
      })
    }
  }

  const parentByChild = new Map<string, { name: string; phone: string | null }>()
  for (const row of parentLinks ?? []) {
    const profile = parentProfileById.get(row.parent_id)
    if (profile) parentByChild.set(row.child_id, profile)
  }

  return (children ?? [])
    .map((child) => {
      const status = statusByChild.get(child.id) ?? 'active'
      const parent = parentByChild.get(child.id)
      const notes = (child.notes ?? '').trim()
      return {
        childId: child.id,
        firstName: child.first_name,
        lastName: child.last_name,
        dateOfBirth: typeof child.date_of_birth === 'string' ? child.date_of_birth : null,
        notes,
        parentName: parent?.name ?? 'Parent',
        parentPhone: parent?.phone ?? null,
        enrollmentStatus: status,
        hasFormAlert: status !== 'active',
        slotStartTime: slotByChild.get(child.id) ?? null,
        slotIntervalMinutes,
        slotAssignments: assignmentsByChild.get(`${child.id}:${courseId}`) ?? [],
      }
    })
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
    .select('id, name, location, schedule_details, class_code, timezone, slot_interval_minutes, max_capacity, price, currency, payment_terms_notes')
    .eq('id', courseId)
    .maybeSingle()

  throwIfSupabaseError(error)
  if (!data) return null
  return {
    id: data.id,
    name: data.name,
    location: data.location,
    scheduleDetails: data.schedule_details,
    courseCode: data.class_code,
    timezone: typeof data.timezone === 'string' && data.timezone ? data.timezone : POOL_TIMEZONE_API_FALLBACK,
    slotIntervalMinutes: parseSlotInterval(data.slot_interval_minutes),
    maxCapacity: typeof data.max_capacity === 'number' ? data.max_capacity : null,
    price: typeof data.price === 'number' ? data.price : null,
    currency: typeof data.currency === 'string' && data.currency ? data.currency : 'USD',
    paymentTermsNotes: typeof data.payment_terms_notes === 'string' ? data.payment_terms_notes : null,
  }
}

export async function fetchSwimmerDateOfBirth(childId: string): Promise<string | null> {
  const { data, error } = await getSupabaseClient().from('children').select('date_of_birth').eq('id', childId).maybeSingle()
  throwIfSupabaseError(error)
  return typeof data?.date_of_birth === 'string' ? data.date_of_birth : null
}
