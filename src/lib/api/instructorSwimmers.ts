import type { ChildInstructorStatus } from '../../types/database'
import { throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'
import { getChildPhotoUrl } from './children'

export interface InstructorSwimmerEntry {
  childId: string
  firstName: string
  lastName: string
  parentName: string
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

  const { data: parentLinks, error: parentLinksError } = await supabase
    .from('parent_child_relationships')
    .select('child_id, parent_id')
    .in('child_id', childIds)

  throwIfSupabaseError(parentLinksError)

  const parentIds = [...new Set((parentLinks ?? []).map((row) => row.parent_id))]
  const parentNameById = new Map<string, string>()

  if (parentIds.length > 0) {
    const { data: parents, error: parentsError } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', parentIds)

    throwIfSupabaseError(parentsError)
    for (const parent of parents ?? []) {
      parentNameById.set(parent.id, parent.full_name)
    }
  }

  const parentByChild = new Map<string, string>()
  for (const row of parentLinks ?? []) {
    const name = parentNameById.get(row.parent_id)
    if (name) {
      parentByChild.set(row.child_id, name)
    }
  }

  const childById = new Map(await Promise.all((children ?? []).map(async (child) =>
    [child.id, { ...child, avatarUrl: await getChildPhotoUrl(child.avatar_path) }] as const)))

  return links.flatMap((link) => {
    const child = childById.get(link.child_id)
    if (!child) return []
    const linkedCourseId = link.class_id as string | null
    return [{
      childId: child.id,
      firstName: child.first_name,
      lastName: child.last_name,
      parentName: parentByChild.get(child.id) ?? 'Parent',
      courseLabel: linkedCourseId ? (courseNameById.get(linkedCourseId) ?? 'Course') : 'No Course yet',
      courseId: linkedCourseId,
      status: link.status as ChildInstructorStatus,
      avatarUrl: child.avatarUrl,
    }]
  })
}
