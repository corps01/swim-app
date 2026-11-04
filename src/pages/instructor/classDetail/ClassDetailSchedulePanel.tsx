import { unassignedSwimmers } from '../../../lib/api/classSlots'
import {
  AlertMessage,
  EmptyState,
  MaterialIcon,
  SectionCard,
  StatusBadge,
} from '../../../components/ui'
import { instructorEditClassPath, instructorTimeSlotPath } from '../../../lib/appNavigation'
import { formatTimeRange12h, weekdayListLabel, weekdayShort } from '../../../lib/classSchedule'
import { cn } from '../../../lib/cn'
import { slotDayCells, useClassSlotData } from '../slots/useClassSlotData'

interface ClassDetailSchedulePanelProps {
  classId: string
  scheduleDetails: string | null
  location: string | null
  slotIntervalMinutes: number | null
  origin: 'classes' | 'swimmers' | 'today' | 'deck'
  onNavigate: (path: string) => void
}

export function ClassDetailSchedulePanel({
  classId,
  scheduleDetails,
  location,
  slotIntervalMinutes,
  origin,
  onNavigate,
}: ClassDetailSchedulePanelProps) {
  const { board, loading, error } = useClassSlotData(classId)

  const cellsBySlot = board ? board.slots.map((slot) => ({ slot, cells: slotDayCells(board, slot) })) : []
  const waiting = board ? unassignedSwimmers(board.swimmers) : []
  const from = origin === 'classes' || origin === 'swimmers' ? origin : 'today'

  return (
    <div className="flex flex-col gap-4">
      <SectionCard title="Class schedule" icon="edit_calendar" description="Weekly days, season dates, and pool location.">
        <ul className="flex flex-col gap-2 text-sm text-slate-700">
          <li className="flex items-start gap-2">
            <MaterialIcon name="schedule" size={18} className="mt-0.5 shrink-0 text-cyan-700" />
            <span>{scheduleDetails?.trim() || 'Schedule not set'}</span>
          </li>
          <li className="flex items-start gap-2">
            <MaterialIcon name="location_on" size={18} className="mt-0.5 shrink-0 text-cyan-700" />
            <span>{location?.trim() || 'Location not set'}</span>
          </li>
          {slotIntervalMinutes ? (
            <li className="flex items-start gap-2">
              <MaterialIcon name="timelapse" size={18} className="mt-0.5 shrink-0 text-cyan-700" />
              <span>{slotIntervalMinutes}-minute lesson slots inside each class block</span>
            </li>
          ) : null}
        </ul>
        <button
          type="button"
          onClick={() => onNavigate(instructorEditClassPath(classId, { from }))}
          className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-lg bg-cyan-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-800"
        >
          <MaterialIcon name="edit" size={18} />
          Edit schedule
        </button>
      </SectionCard>

      {loading ? (
        <p className="py-4 text-center text-sm text-slate-500">Loading time slots…</p>
      ) : error ? (
        <AlertMessage>{error}</AlertMessage>
      ) : !board ? null : !board.slotIntervalMinutes || board.daysOfWeek.length === 0 || board.slots.length === 0 ? (
        <EmptyState
          title="Time slots aren't set up yet"
          description="Set weekly days and a lesson length in Edit schedule to split this class into assignable time slots."
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <SectionCard
            title="Lesson times"
            icon="view_timeline"
            count={board.slots.length}
            description={`${board.slotIntervalMinutes}-minute lessons on ${weekdayListLabel(board.daysOfWeek)}. Tap a time to place swimmers or share its QR code.`}
          >
            <ul className="flex flex-col gap-2">
              {cellsBySlot.map(({ slot, cells }) => {
                const open = cells.filter((cell) => !cell.swimmer).length
                return (
                  <li key={slot.start}>
                    <button
                      type="button"
                      onClick={() => onNavigate(instructorTimeSlotPath(classId, slot.start))}
                      className="flex w-full items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 text-left hover:bg-slate-100"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-slate-900">{formatTimeRange12h(slot.start, slot.end)}</span>
                        <span className="mt-1.5 flex flex-wrap gap-1.5">
                          {cells.map((cell) => (
                            <span
                              key={cell.day}
                              className={cn(
                                'inline-flex h-6 items-center gap-1 rounded-md px-2 text-xs',
                                cell.swimmer
                                  ? 'border border-slate-200 bg-white text-slate-700'
                                  : 'border border-dashed border-amber-300 bg-amber-50 text-amber-800',
                              )}
                            >
                              <span className="font-semibold">{weekdayShort(cell.day)}</span>
                              {cell.swimmer ? cell.swimmer.firstName : 'Open'}
                            </span>
                          ))}
                        </span>
                      </span>
                      <StatusBadge tone={open === 0 ? 'positive' : 'attention'}>
                        {open === 0 ? 'Full' : `${open} open`}
                      </StatusBadge>
                      <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-slate-400" />
                    </button>
                  </li>
                )
              })}
            </ul>
          </SectionCard>

          <SectionCard
            title="Not in a time slot"
            icon="pending_actions"
            count={waiting.length}
            description={
              waiting.length > 0
                ? 'Enrolled in the class but without a lesson time. Open a time slot to place them.'
                : 'Every enrolled swimmer has a lesson time.'
            }
          >
            {waiting.length > 0 ? (
              <ul className="flex flex-wrap gap-2">
                {waiting.map((swimmer) => (
                  <li
                    key={swimmer.childId}
                    className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
                  >
                    {swimmer.firstName} {swimmer.lastName}
                    {swimmer.enrollmentStatus === 'pending' ? (
                      <StatusBadge tone="attention" className="ml-2">
                        Pending
                      </StatusBadge>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Nothing to do here.</p>
            )}
          </SectionCard>
        </div>
      )}
    </div>
  )
}
