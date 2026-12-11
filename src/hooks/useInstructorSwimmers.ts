import { useCallback } from 'react'
import { fetchInstructorSwimmers, type InstructorSwimmerEntry } from '../lib/api/instructorSwimmers'
import { useAuth } from './useAuth'
import { useWorkspaceQuery } from './useWorkspaceQuery'

const EMPTY_ROSTER: InstructorSwimmerEntry[] = []

export function useInstructorSwimmers(courseId?: string, enabled = true) {
  const { signedIn, isInstructor, user } = useAuth()
  const key = signedIn && isInstructor && user ? JSON.stringify([user.id, courseId]) : null
  const fetchRoster = useCallback(() => fetchInstructorSwimmers(courseId), [courseId])
  const { data, loading, error, refresh } = useWorkspaceQuery(key, fetchRoster, enabled)

  return { swimmers: data ?? EMPTY_ROSTER, loading, error, refresh }
}
