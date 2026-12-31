import { formatAppError, throwIfSupabaseError } from '../errors'
import { getSupabaseClient } from '../supabase'
import { isNetworkError } from '../network'
import { validatedUpload } from './validatedUpload'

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

/** Why a saved note could not be posted, so the outbox knows whether to try again by itself. */
export class ProgressPostError extends Error {
  kind: 'network' | 'busy' | 'signin' | 'denied' | 'photo' | 'attachment' | 'invalid'
  constructor(kind: ProgressPostError['kind'], cause: unknown) {
    super(formatAppError(cause), { cause })
    this.kind = kind
  }
}
const REQUEST_LIMIT_MS = 45_000

/** The account the server sees now, not the one the screen shows. */
export async function confirmedUserId(): Promise<string> {
  const { data, error } = await Promise.race([
    getSupabaseClient().auth.getUser(),
    new Promise<never>((_, reject) => setTimeout(() => reject(new ProgressPostError('network', new Error('Timed out'))), REQUEST_LIMIT_MS)),
  ])
  if (isNetworkError(error)) throw new ProgressPostError('network', error)
  if (error || !data.user) throw new ProgressPostError('signin', error ?? new Error('Sign in again.'))
  return data.user.id
}

export async function uploadProgressPhoto(childId: string, photo: Blob): Promise<string> {
  const { data, error } = await validatedUpload('progress-photos', `${childId}/${crypto.randomUUID()}.jpg`, photo, AbortSignal.timeout(REQUEST_LIMIT_MS))
  if (error) {
    const status: number | undefined = error.context?.status
    throw new ProgressPostError(isNetworkError(error) ? 'network' : status === 401 ? 'signin' : status === 403 ? 'denied'
      : status === 400 || status === 413 || status === 422 ? 'photo' : 'busy', error)
  }
  if (typeof data?.path !== 'string' || !data.path.startsWith(childId + '/')) throw new ProgressPostError('busy', new Error('Missing progress photo path.'))
  return data.path
}

export interface NewProgressLog {
  /** Made on the device when the note is written. Sending it again cannot post it twice. */
  id: string
  instructorId: string
  childId: string
  courseId: string | null
  note: string
  photoPaths: string[]
  /** Set when the note was written well before it is sent; otherwise the server's clock is used. */
  createdAt?: string
}

export async function insertProgressLog(log: NewProgressLog): Promise<void> {
  const { error, status } = await getSupabaseClient().from('progress_logs').insert({
    id: log.id, child_id: log.childId, instructor_id: log.instructorId, class_id: log.courseId, note: log.note.trim() || null,
    photo_url: log.photoPaths[0] ?? null, photo_urls: log.photoPaths, ...(log.createdAt ? { created_at: log.createdAt } : {}),
  }).abortSignal(AbortSignal.timeout(REQUEST_LIMIT_MS))
  if (!error) return
  // Access is checked before the key, so a post that did arrive can also be answered with a refusal.
  if ((error.code === '23505' || error.code === '42501') && await progressLogExists(log)) return
  throw new ProgressPostError(!status ? 'network' : status === 401 ? 'signin' : status >= 500 || status === 429 ? 'busy'
    : error.code === '42501' ? /photo attachment/i.test(error.message) ? 'attachment' : 'denied' : 'invalid', error)
}

/** True when this exact post is already saved for this instructor. */
export async function progressLogExists({ id, instructorId, childId }: Pick<NewProgressLog, 'id' | 'instructorId' | 'childId'>): Promise<boolean> {
  const { data, error, status } = await getSupabaseClient().from('progress_logs').select('id').eq('id', id).eq('instructor_id', instructorId).eq('child_id', childId)
    .abortSignal(AbortSignal.timeout(REQUEST_LIMIT_MS)).maybeSingle()
  if (error) throw new ProgressPostError(status ? 'busy' : 'network', error)
  return Boolean(data)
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
