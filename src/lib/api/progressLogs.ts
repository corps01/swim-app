import { formatAppError, throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'
import { uploadProgressPhotos, removeUploadedProgressPhoto } from './uploadProgressPhoto'

export interface ProgressLog {
  id: string
  childId: string
  instructorId: string
  instructorName: string
  courseId: string | null
  photoUrl: string | null
  photoUrls: string[]
  note: string | null
  createdAt: string
}

interface ProgressLogRow {
  id: string
  child_id: string
  instructor_id: string
  class_id: string | null
  photo_url: string | null
  photo_urls: string[] | null
  note: string | null
  created_at: string
}

function mapRow(row: ProgressLogRow, instructorName: string): ProgressLog {
  return {
    id: row.id,
    childId: row.child_id,
    instructorId: row.instructor_id,
    instructorName,
    courseId: row.class_id,
    photoUrl: row.photo_url,
    photoUrls: row.photo_urls?.length ? row.photo_urls : row.photo_url ? [row.photo_url] : [],
    note: row.note,
    createdAt: row.created_at,
  }
}

async function instructorNamesForIds(ids: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  if (ids.length === 0) return map

  const supabase = getSupabaseClient()
  const { data, error } = await supabase.from('profiles').select('id, full_name').in('id', ids)
  throwIfSupabaseError(error)
  for (const row of data ?? []) {
    map.set(row.id, row.full_name?.trim() || 'Instructor')
  }
  return map
}

export interface CreateProgressLogInput {
  childId: string
  courseId?: string | null
  note?: string
  photoFile?: File | null
  photoFiles?: File[]
}

export async function createProgressLog(input: CreateProgressLogInput): Promise<ProgressLog> {
  const supabase = getSupabaseClient()
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  throwIfSupabaseError(authError)
  if (!user) throw new Error('You must be signed in to post an update.')

  const note = input.note?.trim() || null
  const files = input.photoFiles?.length ? input.photoFiles : input.photoFile ? [input.photoFile] : []
  if (files.length > 5) throw new Error('Choose no more than 5 photos for one update.')
  const uploaded = files.length ? await uploadProgressPhotos(input.childId, files) : []
  const photoUrls = uploaded.map((photo) => photo.objectPath)
  const photoUrl = photoUrls[0] ?? null

  if (!photoUrl && !note) {
    throw new Error('Add a note or photo before posting.')
  }

  const { data, error } = await supabase
    .from('progress_logs')
    .insert({
      child_id: input.childId,
      instructor_id: user.id,
      class_id: input.courseId ?? null,
      photo_url: photoUrl,
      photo_urls: photoUrls,
      note,
    })
    .select('id, child_id, instructor_id, class_id, photo_url, photo_urls, note, created_at')
    .single()

  if (error) {
    if (uploaded.length) {
      const cleanup = await Promise.allSettled(uploaded.map((photo) => removeUploadedProgressPhoto(photo.objectPath)))
      if (cleanup.some((result) => result.status === 'rejected')) {
        throw new Error(`${formatAppError(error)} Some uploaded photos could not be cleaned up; retry posting or contact support.`)
      }
    }
    throw new Error(formatAppError(error))
  }
  const names = await instructorNamesForIds([user.id])
  return mapRow(data as ProgressLogRow, names.get(user.id) ?? 'Instructor')
}

export async function fetchProgressLogsForChild(childId: string): Promise<ProgressLog[]> {
  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('progress_logs')
    .select('id, child_id, instructor_id, class_id, photo_url, photo_urls, note, created_at')
    .eq('child_id', childId)
    .order('created_at', { ascending: false })

  throwIfSupabaseError(error)
  const rows = (data ?? []) as ProgressLogRow[]
  const instructorIds = [...new Set(rows.map((row) => row.instructor_id))]
  const names = await instructorNamesForIds(instructorIds)

  return rows.map((row) => mapRow(row, names.get(row.instructor_id) ?? 'Instructor'))
}

export async function deleteProgressLog(logId: string): Promise<void> {
  const supabase = getSupabaseClient()
  const { error } = await supabase.from('progress_logs').delete().eq('id', logId)
  throwIfSupabaseError(error)
}

export async function fetchLatestProgressLogsByChildIds(
  childIds: string[],
): Promise<Map<string, ProgressLog>> {
  const result = new Map<string, ProgressLog>()
  const unique = [...new Set(childIds.filter(Boolean))]
  if (unique.length === 0) return result

  const supabase = getSupabaseClient()
  const { data, error } = await supabase
    .from('progress_logs')
    .select('id, child_id, instructor_id, class_id, photo_url, photo_urls, note, created_at')
    .in('child_id', unique)
    .order('created_at', { ascending: false })

  throwIfSupabaseError(error)
  const rows = (data ?? []) as ProgressLogRow[]
  const instructorIds = [...new Set(rows.map((row) => row.instructor_id))]
  const names = await instructorNamesForIds(instructorIds)

  for (const row of rows) {
    if (!result.has(row.child_id)) {
      result.set(row.child_id, mapRow(row, names.get(row.instructor_id) ?? 'Instructor'))
    }
  }
  return result
}
