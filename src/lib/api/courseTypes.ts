import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'
import type { CourseType } from '../../types/course'

export async function fetchCourseTypes(instructorId: string): Promise<CourseType[]> {
  const { data, error } = await getSupabaseClient()
    .from('course_types')
    .select('id,instructor_id,name,duration_minutes,notes,created_at,updated_at')
    .eq('instructor_id', instructorId)
    .order('name')
  if (error) throw new Error(formatAppError(error))
  return (data ?? []) as CourseType[]
}

export async function saveCourseType(input: {
  id?: string
  instructor_id: string
  name: string
  duration_minutes?: number | null
  notes?: string | null
}): Promise<CourseType> {
  const name = input.name.trim()
  if (!name || name.length > 80) throw new Error('Enter a Course type name under 80 characters.')
  const duration = input.duration_minutes ?? null
  if (duration !== null && (!Number.isInteger(duration) || duration < 5 || duration > 60)) {
    throw new Error('Session length must be between 5 and 60 minutes.')
  }
  const notes = input.notes?.trim() || null
  if (notes && notes.length > 500) throw new Error('Notes must be 500 characters or fewer.')

  const supabase = getSupabaseClient()
  const id = input.id ?? crypto.randomUUID()
  const payload = {
    id,
    instructor_id: input.instructor_id,
    name,
    duration_minutes: duration,
    notes,
    updated_at: new Date().toISOString(),
  }
  const { error } = input.id
    ? await supabase.from('course_types').update(payload).eq('id', input.id).eq('instructor_id', input.instructor_id)
    : await supabase.from('course_types').insert(payload)
  if (error) throw new Error(formatAppError(error))
  const { data, error: readError } = await supabase.from('course_types')
    .select('id,instructor_id,name,duration_minutes,notes,created_at,updated_at')
    .eq('id', id).eq('instructor_id', input.instructor_id).maybeSingle()
  if (readError) throw new Error(formatAppError(readError))
  if (!data) throw new Error('Course type was saved, but it could not be reloaded. Refresh and check saved Course types.')
  return data as CourseType
}

export async function deleteCourseType(id: string, instructorId: string): Promise<void> {
  const { error } = await getSupabaseClient().from('course_types')
    .delete().eq('id', id).eq('instructor_id', instructorId)
  if (error) throw new Error(formatAppError(error))
}
