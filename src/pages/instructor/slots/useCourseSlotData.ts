import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../../hooks/useAuth'
import { fetchInstructorCourse } from '../../../lib/api/courses'
import { fetchCourseSlotBoard, type CourseSlotBoard, type CourseSlotSwimmer } from '../../../lib/api/courseSlots'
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

  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt(value => value + 1), [])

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
  }, [courseId, user?.id, attempt])

  return { board, courseRow, loading, error, setError, reload, retry }
}

export interface SlotDayCell {
 day: number
 swimmer: CourseSlotSwimmer | null
 swimmers: CourseSlotSwimmer[]
 capacity: number
 remaining: number
}
/** Occupancy is per weekly rule, not per Course. */
export function slotDayCells(board: CourseSlotBoard, slot: CourseTimeSlot): SlotDayCell[] {
 return board.daysOfWeek.filter(day => board.slotsByDay[day]?.some(s => s.start === slot.start)).map(day => {
 const swimmers = board.swimmers.filter(s => s.assignments.some(a => a.dayOfWeek === day && a.slotStartTime === slot.start))
 const capacity = board.capacityByDay[day] ?? 1
 return {day,swimmer:swimmers[0] ?? null,swimmers,capacity,remaining:Math.max(0,capacity-swimmers.length)}
 })
}
