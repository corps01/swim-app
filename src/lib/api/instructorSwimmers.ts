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

export async function fetchInstructorSwimmers(courseId?: string): Promise<InstructorSwimmerEntry[]> {
  const supabase = getSupabaseClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  throwIfSupabaseError(authError)
  if (!user) {
    throw new Error('You must be signed in to view swimmers.')
  }

  const instructorId = user.id

  let linksQuery = supabase
    .from('child_instructor_relationships')
    .select('child_id, status, class_id')
    .eq('instructor_id', instructorId)
    .eq('status', 'active')

  if (courseId) {
    linksQuery = linksQuery.eq('class_id', courseId)
  }

  const { data: links, error: linksError } = await linksQuery

  throwIfSupabaseError(linksError)
  if (!links?.length) return []

  const childIds = links.map((row) => row.child_id)
  const statusByChild = new Map(links.map((row) => [row.child_id, row.status as ChildInstructorStatus]))
  const courseIdByChild = new Map(links.map((row) => [row.child_id, row.class_id as string | null]))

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

  return await Promise.all((children ?? []).map(async (child) => {
    const cid = courseIdByChild.get(child.id) ?? null
    const courseLabel = cid ? (courseNameById.get(cid) ?? 'Course') : 'Course'

    return {
      childId: child.id,
      firstName: child.first_name,
      lastName: child.last_name,
      parentName: parentByChild.get(child.id) ?? 'Parent',
      courseLabel,
      courseId: cid,
      status: statusByChild.get(child.id) ?? 'active',
      avatarUrl: await getChildPhotoUrl(child.avatar_path),
    }
  }))
}
