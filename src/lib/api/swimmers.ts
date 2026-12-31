import type { ChildInstructorStatus } from '../../types/database'
import { normalizeDateOnlyString } from '../dateOnly'
import type { SwimmerCourseEnrollment, SwimmerRosterEntry } from '../swimmers'
import type { SessionSlotAssignment } from '../courseSchedule'
import { fetchCourseSeasonRanges } from './courseSchedule'
import { fetchSlotAssignments } from './courseSlots'
import { throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'
import { normalizePaymentTermsNote } from '../coursePaymentSchedule'
import { getChildPhotoUrl } from './children'

/** A parent's view of an enrollment, including students who only hold single Sessions. */
export interface ParentEnrollment extends SwimmerCourseEnrollment { datedOnly: boolean }
export interface ParentSwimmer extends SwimmerRosterEntry { enrollments: ParentEnrollment[] }

type CourseRow = {
  id: string
  name: string
  course_type_name: string | null
  schedule_details: string | null
  location: string | null
  slot_interval_minutes: number | null
  price: number | null
  currency: string | null
  payment_terms_notes: string | null
}

type InstructorLinkRow = {
  child_id: string
  status: ChildInstructorStatus
  instructor_id: string
  class_id: string | null
  slot_start_time: string | null
  dated_only: boolean
  classes: CourseRow | CourseRow[] | null
}

function normalizeEmbeddedCourse(value: CourseRow | CourseRow[] | null): CourseRow | null {
  if (!value) return null
  if (Array.isArray(value)) return value[0] ?? null
  return value
}

function mapLinkToEnrollment(
  link: InstructorLinkRow,
  instructorNameById: Map<string, string>,
  seasonByCourseId: Map<string, { seasonStart: string; seasonEnd: string | null }>,
  assignmentsByKey: Map<string, SessionSlotAssignment[]>,
): ParentEnrollment {
  const swimCourse = normalizeEmbeddedCourse(link.classes)
  const season = link.class_id ? seasonByCourseId.get(link.class_id) : undefined
  const assignments =
    link.class_id ? (assignmentsByKey.get(`${link.child_id}:${link.class_id}`) ?? []) : []
  return {
    courseId: link.class_id,
    courseName: swimCourse?.name ?? null,
    courseTypeName: swimCourse?.course_type_name ?? null,
    scheduleDetails: swimCourse?.schedule_details ?? null,
    location: swimCourse?.location ?? null,
    instructorName: instructorNameById.get(link.instructor_id) ?? null,
    seasonStart: season?.seasonStart ?? null,
    seasonEnd: season?.seasonEnd ?? null,
    slotStartTime: assignments[0]?.slotStartTime ?? (typeof link.slot_start_time === 'string' ? link.slot_start_time : null),
    slotIntervalMinutes:
      typeof swimCourse?.slot_interval_minutes === 'number' ? swimCourse.slot_interval_minutes : null,
    slotAssignments: assignments,
    status: link.status,
    datedOnly: link.dated_only,
    price: swimCourse?.price ?? null,
    currency: swimCourse?.currency ?? 'USD',
    paymentTermsNotes: normalizePaymentTermsNote(swimCourse?.payment_terms_notes),
  }
}

export async function fetchParentSwimmers(parentId: string): Promise<ParentSwimmer[]> {
  const supabase = getSupabaseClient()

  const { data: parentLinks, error: parentError } = await supabase
    .from('parent_child_relationships')
    .select('child_id')
    .eq('parent_id', parentId)

  throwIfSupabaseError(parentError)
  if (!parentLinks?.length) return []

  const childIds = parentLinks.map((row) => row.child_id)

  const { data: children, error: childrenError } = await supabase
    .from('children')
    .select('id, first_name, last_name, date_of_birth, notes, avatar_path')
    .in('id', childIds)

  throwIfSupabaseError(childrenError)

  const { data: instructorLinks, error: instructorError } = await supabase
    .from('child_instructor_relationships')
    .select(
      `
      child_id,
      status,
      instructor_id,
      class_id,
      slot_start_time,
      dated_only,
      classes (
        id,
        name,
        schedule_details,
        location,
        slot_interval_minutes
        , price
        , currency
        , payment_terms_notes
      )
    `,
    )
    .in('child_id', childIds)

  throwIfSupabaseError(instructorError)

  const links = (instructorLinks ?? []) as InstructorLinkRow[]
  const instructorIds = [...new Set(links.map((row) => row.instructor_id))]

  const instructorNameById = new Map<string, string>()
  if (instructorIds.length > 0) {
    const { data: instructors, error: profilesError } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', instructorIds)

    throwIfSupabaseError(profilesError)
    for (const instructor of instructors ?? []) {
      instructorNameById.set(instructor.id, instructor.full_name)
    }
  }

  const linksByChild = new Map<string, InstructorLinkRow[]>()
  for (const link of links) {
    const bucket = linksByChild.get(link.child_id) ?? []
    bucket.push(link)
    linksByChild.set(link.child_id, bucket)
  }

  const courseIds = [
    ...new Set(links.map((link) => link.class_id).filter((id): id is string => Boolean(id))),
  ]
  const [seasonByCourseId, assignmentsByKey] = await Promise.all([
    fetchCourseSeasonRanges(courseIds),
    fetchSlotAssignments(courseIds, childIds),
  ])

  return await Promise.all((children ?? []).map(async (child) => {
    const childLinks = linksByChild.get(child.id) ?? []
    const enrollments = childLinks.map((link) =>
      mapLinkToEnrollment(link, instructorNameById, seasonByCourseId, assignmentsByKey),
    )
    const hasActiveCourse = enrollments.some((row) => row.status === 'active' && row.courseId)

    return {
      id: child.id,
      firstName: child.first_name,
      lastName: child.last_name,
      dateOfBirth: normalizeDateOnlyString(String(child.date_of_birth ?? '')),
      notes: child.notes ?? '',
      enrollments,
      enrollmentBadge: hasActiveCourse ? 'enrolled' : 'not_enrolled',
      avatarUrl: await getChildPhotoUrl(child.avatar_path),
    }
  }))
}
