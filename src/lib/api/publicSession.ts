import { parentSchedulePath, type SessionLink } from '../appNavigation'
import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'
import type { LocationCard } from './schedule'

/** What anyone with the link may see. No students, attendance, notes or entry details. */
export interface PublicSession {
  class_id: string; course: string; instructor_id: string; instructor: string
  /** Names the Session in links. `date` and `start` are when it happens now, in the course's time zone. */
  base_date: string; base_start: string; date: string; start: string; end: string
  starts_at: string; ends_at: string; timezone: string
  status: 'open' | 'full' | 'cancelled' | 'past'
  /** The location's name. Null when it is not public. */
  place: string | null
  /** Details of a saved public location. Missing keys are shown after booking. */
  location: LocationCard | null
}

/** Null when the Session is not public or does not exist. Works signed out. */
export async function fetchPublicSession(link: SessionLink): Promise<PublicSession | null> {
  const { data, error } = await getSupabaseClient().rpc('get_public_session', { p_class_id: link.courseId, p_date: link.date, p_start: link.start })
  if (error) throw new Error(formatAppError(error))
  return data as PublicSession | null
}

/** Where a parent asks for this Session. Visitors sign in first. */
export const publicSessionBookingPath = (session: PublicSession) =>
  parentSchedulePath({ kind: 'one_time', courseId: session.class_id, session: { date: session.base_date, start: session.base_start } })
