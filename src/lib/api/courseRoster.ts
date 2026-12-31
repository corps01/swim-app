import { formatAppError, throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'

/** Students who only hold single dated Sessions in this course. They do not use an enrollment place. */
export async function fetchCourseGuests(courseId: string): Promise<Set<string>> {
  const { data, error } = await getSupabaseClient().from('child_instructor_relationships').select('child_id').eq('class_id', courseId).eq('dated_only', true)
  throwIfSupabaseError(error)
  return new Set((data ?? []).map(row => row.child_id as string))
}

/** Retires enrollment and releases slots atomically while retaining invoices and receipts. */
export async function removeChildFromCourse(input: { courseId: string; childId: string }): Promise<void> {
 const { error } = await getSupabaseClient().rpc('retire_course_enrollment', { cid: input.courseId, child: input.childId })
 if (error) throw new Error(formatAppError(error))
}
