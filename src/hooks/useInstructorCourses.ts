import { useCallback, useEffect, useState } from 'react'
import { fetchInstructorCourses } from '../lib/api/courses'
import type { SwimCourse } from '../types/course'
import { formatAppError } from '../lib/errors'

export function useInstructorCourses(instructorId: string | undefined) {
  const [courses, setCourses] = useState<SwimCourse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!instructorId) {
      setCourses([])
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      const rows = await fetchInstructorCourses(instructorId)
      setCourses(rows)
      setError(null)
    } catch (err) {
      setError(formatAppError(err))
      setCourses([])
    } finally {
      setLoading(false)
    }
  }, [instructorId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  return { courses, loading, error, refresh }
}
