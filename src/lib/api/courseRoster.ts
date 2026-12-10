import { formatAppError, throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'

const ROSTER_SQL_HINT =
  'Adding students from the course page needs docs/sql/15-instructor-class-roster.sql. Run it in the Supabase SQL Editor, then try again.'

function isPermissionError(error: { code?: string; message?: string }): boolean {
  const message = error.message?.toLowerCase() ?? ''
  return error.code === '42501' || message.includes('row-level security') || message.includes('row level security')
}

async function currentUserId(): Promise<string> {
  const supabase = getSupabaseClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  throwIfSupabaseError(error)
  if (!user) throw new Error('You must be signed in.')
  return user.id
}

/**
 * Enrolls a swimmer already linked to this instructor into one of the instructor's courses.
 * Reactivates an existing pending or inactive row instead of inserting a duplicate.
 */
export async function assignChildToCourse(input: { courseId: string; childId: string }): Promise<void> {
  const supabase = getSupabaseClient()
  const instructorId = await currentUserId()

  const { data: existing, error: existingError } = await supabase
    .from('child_instructor_relationships')
    .select('id, status')
    .eq('class_id', input.courseId)
    .eq('child_id', input.childId)
  throwIfSupabaseError(existingError)

  const rows = existing ?? []
  if (rows.some((row) => row.status === 'active')) return
  if (rows[0]) {
    const { error } = await supabase
      .from('child_instructor_relationships')
      .update({ status: 'active' })
      .eq('id', rows[0].id)
    throwIfSupabaseError(error)
    return
  }

  const { error } = await supabase.from('child_instructor_relationships').insert({
    child_id: input.childId,
    instructor_id: instructorId,
    class_id: input.courseId,
    status: 'active',
  })
  if (!error) return
  if (error.code === '23505') return
  if (isPermissionError(error)) throw new Error(`${formatAppError(error)} ${ROSTER_SQL_HINT}`)
  throw new Error(formatAppError(error))
}

/** Retires enrollment and releases slots atomically while retaining invoices and receipts. */
export async function removeChildFromCourse(input: { courseId: string; childId: string }): Promise<void> {
 const { error } = await getSupabaseClient().rpc('retire_course_enrollment', { cid: input.courseId, child: input.childId })
 if (error) throw new Error(formatAppError(error))
}
