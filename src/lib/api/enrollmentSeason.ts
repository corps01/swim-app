import { getSupabaseClient } from '../supabase'
import { formatAppError } from '../errors'

export interface SeasonRequest {
  course: string
  code?: string
  rule?: string
  start: string | null
  days?: number[]
}

export interface EnrollmentSeason {
  from: string
  until: string | null
  timezone: string
  cancelled: number
  sessions: { date: string; start: string; changed: boolean; upcoming: boolean }[]
}

export async function fetchEnrollmentSeason(request: SeasonRequest): Promise<EnrollmentSeason | null> {
  const {data, error} = await getSupabaseClient().rpc('enrollment_season_preview', {
    p_course: request.course, p_code: request.code ?? null, p_rule: request.rule ?? null,
    p_start: request.start, p_days: request.days ?? null,
  })
  if (error) throw new Error(formatAppError(error))
  if (data == null) return null
  if (!data.from || !data.timezone || !Array.isArray(data.sessions)) {
    throw new Error('Incomplete season schedule.')
  }
  return data
}
