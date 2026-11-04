import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../../../hooks/useAuth'
import { fetchInstructorClass } from '../../../lib/api/classes'
import { fetchClassSlotBoard, swimmerForCell, type ClassSlotBoard } from '../../../lib/api/classSlots'
import { formatAppError } from '../../../lib/errors'
import type { ClassTimeSlot } from '../../../lib/classSchedule'
import type { SwimClass } from '../../../types/class'

/** Class row (for the join code) and slot board, for classes the signed-in instructor owns. */
export function useClassSlotData(classId: string) {
  const { user } = useAuth()
  const [board, setBoard] = useState<ClassSlotBoard | null>(null)
  const [classRow, setClassRow] = useState<SwimClass | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setBoard(await fetchClassSlotBoard(classId))
  }, [classId])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const [row, nextBoard] = await Promise.all([fetchInstructorClass(classId), fetchClassSlotBoard(classId)])
        if (cancelled) return
        const owned = row && row.instructor_id === user?.id ? row : null
        setClassRow(owned)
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
  }, [classId, user?.id])

  return { board, classRow, loading, error, setError, reload }
}

export interface SlotDayCell {
  day: number
  swimmer: ReturnType<typeof swimmerForCell>
}

/** Who holds this time on each of the class's weekdays. */
export function slotDayCells(board: ClassSlotBoard, slot: ClassTimeSlot): SlotDayCell[] {
  return board.daysOfWeek.map((day) => ({ day, swimmer: swimmerForCell(board.swimmers, day, slot.start) }))
}
