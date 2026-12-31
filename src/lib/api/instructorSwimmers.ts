import type { ChildInstructorStatus } from '../../types/database'
import { throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'
import { getChildPhotoUrl } from './children'
import { fetchStudentFamilies } from './families'

export interface StudentFamily { id: string; name: string }

export interface InstructorSwimmerEntry {
  childId: string
  firstName: string
  lastName: string
  parentName: string
  families: StudentFamily[]
  courseLabel: string
  courseId: string | null
  status: ChildInstructorStatus
  avatarUrl: string | null
}

/** One row per enrollment, so a student in two Courses appears once for each. */
export async function fetchInstructorSwimmers(courseId?: string): Promise<InstructorSwimmerEntry[]> {
  const supabase = getSupabaseClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  throwIfSupabaseError(authError)
  if (!user) {
    throw new Error('You must be signed in to view students.')
  }

  const instructorId = user.id

  let linksQuery = supabase
    .from('child_instructor_relationships')
    .select('child_id, status, class_id')
    .eq('instructor_id', instructorId)
    .in('status', ['active', 'pending'])

  if (courseId) {
    linksQuery = linksQuery.eq('class_id', courseId)
  }

  const { data: links, error: linksError } = await linksQuery

  throwIfSupabaseError(linksError)
  if (!links?.length) return []

  const childIds = [...new Set(links.map((row) => row.child_id))]

  const courseIds = [...new Set(links.map((row) => row.class_id).filter(Boolean))] as string[]
  const courseNameById = new Map<string, string>()

  if (courseIds.length > 0) {
    const { data: courses, error: coursesError } = await supabase
      .from('classes')
      .select('id, name')
      .in('id', courseIds)

    throwIfSupabaseError(coursesError)
    for (const swimCourse of courses ?? []) {
      courseNameById.set(swimCourse.id, swimCourse.name)
    }
  }

  const { data: children, error: childrenError } = await supabase
    .from('children')
    .select('id, first_name, last_name, avatar_path')
    .in('id', childIds)

  throwIfSupabaseError(childrenError)

  const families = await fetchStudentFamilies(childIds)

  const childById = new Map(await Promise.all((children ?? []).map(async (child) =>
    [child.id, { ...child, avatarUrl: await getChildPhotoUrl(child.avatar_path) }] as const)))

  return links.flatMap((link) => {
    const child = childById.get(link.child_id)
    if (!child) return []
    const own = families.filter(row => row.child_id === child.id).map(row => ({ id: row.parent_id, name: row.name ?? 'Parent' }))
    const linkedCourseId = link.class_id as string | null
    return [{
      childId: child.id,
      firstName: child.first_name,
      lastName: child.last_name,
      parentName: own.map(family => family.name).join(', ') || 'Parent',
      families: own,
      courseLabel: linkedCourseId ? (courseNameById.get(linkedCourseId) ?? 'Course') : 'No Course yet',
      courseId: linkedCourseId,
      status: link.status as ChildInstructorStatus,
      avatarUrl: child.avatarUrl,
    }]
  })
}
