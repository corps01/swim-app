import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../../hooks/useAuth'
import { fetchInstructorCourse } from '../../../lib/api/courses'
import { fetchCourseSlotBoard, swimmerForCell, type CourseSlotBoard } from '../../../lib/api/courseSlots'
import { formatAppError } from '../../../lib/errors'
import type { CourseTimeSlot } from '../../../lib/courseSchedule'
import type { SwimCourse } from '../../../types/course'

/** Course row (for the join code) and slot board, for courses the signed-in instructor owns. */
export function useCourseSlotData(courseId: string) {
  const { user } = useAuth()
  const [board, setBoard] = useState<CourseSlotBoard | null>(null)
  const [courseRow, setCourseRow] = useState<SwimCourse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setBoard(await fetchCourseSlotBoard(courseId))
  }, [courseId])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const [row, nextBoard] = await Promise.all([fetchInstructorCourse(courseId), fetchCourseSlotBoard(courseId)])
        if (cancelled) return
        const owned = row && row.instructor_id === user?.id ? row : null
        setCourseRow(owned)
        setBoard(owned ? nextBoard : null)
      } catch (err) {
        if (!cancelled) setError(formatAppError(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [courseId, user?.id])

  return { board, courseRow, loading, error, setError, reload }
}

export interface SlotDayCell {
  day: number
  swimmer: ReturnType<typeof swimmerForCell>
}

/** Who holds this time on each of the course's weekdays. */
export function slotDayCells(board: CourseSlotBoard, slot: CourseTimeSlot): SlotDayCell[] {
  return board.daysOfWeek.map((day) => ({ day, swimmer: swimmerForCell(board.swimmers, day, slot.start) }))
}
