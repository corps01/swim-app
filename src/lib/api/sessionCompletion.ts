import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'
import type { CoursePolicy, InstructorSession } from './schedule'

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await getSupabaseClient().rpc(name, args)
  if (error) throw new Error(formatAppError(error))
  return data as T
}

/** Completion of one ended Session (migration 67). `missing` lists student names and never blocks completion. */
export interface SessionCompletion {
  class_id: string; base_date: string; base_start: string
  completed_at: string | null
  missing: { attendance: string[]; buds: string[]; progress: string[] }
  history: { id: string; completed_at: string; undone_at: string; note: string | null }[]
}

export type SessionIdentity = Pick<InstructorSession, 'class_id' | 'base_date' | 'base_start'>
export const sessionId = (session: SessionIdentity) => `${session.class_id}:${session.base_date}:${session.base_start}`

/** Ended Sessions with students, up to 62 days. */
export const fetchSessionCompletions = (from: string, to: string, classId?: string) =>
  call<SessionCompletion[]>('get_session_completions', { p_from: from, p_to: to, p_class_id: classId ?? null })
/** Safe to repeat. `complete: false` removes the mark and keeps it in the history. */
export const setSessionComplete = (session: SessionIdentity, complete: boolean, note?: string) =>
  call<SessionCompletion>('set_session_complete', { p_class_id: session.class_id, p_date: session.base_date, p_start: session.base_start, p_complete: complete, p_note: note ?? null })
/** One Session wherever a move put it, or null when it left the schedule. */
export const fetchInstructorSession = (classId: string, baseDate: string, baseStart: string) =>
  call<InstructorSession | null>('get_instructor_session', { p_class_id: classId, p_date: baseDate, p_start: baseStart })
/** The policy version this student's booking keeps. */
export const fetchStudentSessionPolicy = (session: SessionIdentity, childId: string) =>
  call<CoursePolicy>('get_student_session_policy', { p_class_id: session.class_id, p_child_id: childId, p_date: session.base_date, p_start: session.base_start })
