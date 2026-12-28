import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'

/** The signed-in instructor's own note, or null while private notes are not set up on the server. */
export async function fetchStudentNote(childId: string): Promise<{ body: string } | null> {
  const { data, error } = await getSupabaseClient().from('instructor_student_notes').select('body').eq('child_id', childId).maybeSingle()
  if (error && ['42P01', 'PGRST205'].includes(error.code)) return null
  if (error) throw new Error(formatAppError(error))
  return { body: data?.body ?? '' }
}

export async function saveStudentNote(instructorId: string, childId: string, text: string): Promise<void> {
  const body = text.trim()
  const table = getSupabaseClient().from('instructor_student_notes')
  const { error } = body
    ? await table.upsert({ instructor_id: instructorId, child_id: childId, body, updated_at: new Date().toISOString() }, { onConflict: 'instructor_id,child_id' })
    : await table.delete().eq('instructor_id', instructorId).eq('child_id', childId)
  if (error) throw new Error(formatAppError(error))
}
