import { LoadingSkeleton } from '../../../components/ui/LoadingSkeleton'
import { unassignedSwimmers } from '../../../lib/api/courseSlots'
import {
  AlertMessage,
  Disclosure,
  Button,
  EmptyState,
  SectionCard,
  StatusBadge,
} from '../../../components/ui'
import { instructorTimeSlotPath } from '../../../lib/appNavigation'
import { instructorCourseDetailPath, instructorEditCoursePath } from '../../../lib/appNavigation'
import { formatDaySpanLabel, weekdayListLabel } from '../../../lib/courseSchedule'
import { slotDayCells, useCourseSlotData } from '../slots/useCourseSlotData'
import { CourseWeeklySchedule } from '../../../components/instructor/CourseWeeklySchedule'

interface CourseDetailSchedulePanelProps {
  courseId: string
  selectedChildId?: string
  onNavigate: (path: string) => void
}

export function CourseDetailSchedulePanel({
  courseId,
  selectedChildId,
  onNavigate,
}: CourseDetailSchedulePanelProps) {
  const { board, loading, error } = useCourseSlotData(courseId)

  const cellsBySlot = board ? board.slots.map((slot) => ({ slot, cells: slotDayCells(board, slot) })) : []
  const waiting = board ? unassignedSwimmers(board.swimmers) : []
  const selectedChild = board?.swimmers.find(swimmer => swimmer.childId === selectedChildId)

  const editSchedule = <Button type="button" variant="secondary" onClick={() => onNavigate(instructorEditCoursePath(courseId, { tab: 'schedule', from: 'courses' }))}>Edit schedule</Button>

  return (
    <div className="flex flex-col gap-4">
      {loading ? (
        <SectionCard title="Session times" icon="view_timeline">
          <LoadingSkeleton label="Loading session times">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="h-11 w-32 rounded-lg bg-aqua-mist" />
              <div className="h-11 w-52 rounded-lg bg-aqua-mist-strong" />
            </div>
            <div className="mt-3 hidden grid-cols-7 gap-2 rounded-xl bg-slate-50 p-3 md:grid">
              {Array.from({ length: 28 }, (_, index) => (
                <div key={index} className={`${index < 7 ? 'h-6' : 'h-14'} rounded-lg bg-aqua-mist`} />
              ))}
            </div>
            <div className="mt-3 grid gap-2 md:hidden">
              {Array.from({ length: 3 }, (_, index) => (
                <div key={index} className="space-y-2 rounded-xl bg-slate-50 p-3">
                  <div className="h-4 w-24 rounded-lg bg-aqua-mist" />
                  <div className="h-11 rounded-lg bg-aqua-mist-strong" />
                </div>
              ))}
            </div>
          </LoadingSkeleton>
        </SectionCard>
      ) : error ? (
        <AlertMessage>{error}</AlertMessage>
      ) : !board ? null : !board.slotIntervalMinutes && board.daysOfWeek.length > 0 ? (
        <EmptyState
          icon="groups"
          title="Everyone attends the whole Session"
          description={`This Course meets ${formatDaySpanLabel(board.daysOfWeek)} and is not split into shorter times, so students do not need a weekly time. Set a Session length to offer separate times.`}
          action={editSchedule}
        />
      ) : !board.slotIntervalMinutes || board.daysOfWeek.length === 0 || board.slots.length === 0 ? (
        <EmptyState
          title="Session times aren't set up yet"
          description="Set weekly days and a session length in Edit course to split this course into assignable session times."
          action={editSchedule}
        />
      ) : (
        <div className="flex flex-col gap-3">
          {selectedChild ? <p role="status" className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-on-surface">Choose the new recurring weekly time for <strong>{selectedChild.firstName} {selectedChild.lastName}</strong>.</p> : null}
          <SectionCard
            title="Session times"
            icon="view_timeline"
            count={board.slots.length}
            description={`${board.slotIntervalMinutes}-minute sessions on ${weekdayListLabel(board.daysOfWeek)}. Choose a day and time to manage student assignments.`}
          >
            <CourseWeeklySchedule
              rows={cellsBySlot}
              onSelectCell={(day, slotStart) => onNavigate(instructorTimeSlotPath(courseId, slotStart, {
                day,
                childId: selectedChildId,
                from: instructorCourseDetailPath(courseId, { tab: 'schedule', from: 'courses' }),
              }))}
            />
          </SectionCard>

        </div>
      )}
      {!loading && !error && board && board.slotIntervalMinutes && board.daysOfWeek.length > 0 && board.slots.length > 0 && waiting.length > 0 ? (
        <Disclosure title={`Unassigned students · ${waiting.length}`} icon="pending_actions">
          <p className="mb-3 text-sm text-slate-600">These enrolled students need a recurring Session time. Choose a name, then pick a time.</p>
          <ul className="flex flex-wrap gap-2">
            {waiting.map((swimmer) => (
              <li key={swimmer.childId}><button type="button" aria-pressed={swimmer.childId === selectedChildId} onClick={() => { onNavigate(instructorCourseDetailPath(courseId, { tab: 'schedule', from: 'courses', childId: swimmer.childId })); window.scrollTo(0, 0) }} className="inline-flex min-h-11 items-center rounded-lg border border-border bg-surface px-3 text-sm font-semibold text-primary hover:bg-primary/5">
                {swimmer.firstName} {swimmer.lastName}
                {swimmer.enrollmentStatus === 'pending' ? <StatusBadge tone="attention" className="ml-2">Pending</StatusBadge> : null}
              </button></li>
            ))}
          </ul>
        </Disclosure>
      ) : null}
    </div>
  )
}
