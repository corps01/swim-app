import { wavePhaseFor } from '../../../components/graphics/DriftWaves'
import { ClassContextBanner } from '../../../components/home/ClassContextBanner'
import { InstructorShell } from '../../../components/navigation/InstructorShell'
import {
  AlertMessage,
  EmptyState,
  MaterialIcon,
  PageTopBar,
  SectionCard,
  StatusBadge,
} from '../../../components/ui'
import { useAppPath } from '../../../hooks/useAppPath'
import { useAuth } from '../../../hooks/useAuth'
import { unassignedSwimmers } from '../../../lib/api/classSlots'
import {
  instructorClassDetailPath,
  instructorEditClassPath,
  instructorManageClassPath,
  instructorTimeSlotPath,
} from '../../../lib/appNavigation'
import { accentForClass } from '../../../lib/classAccent'
import { formatTimeRange12h, weekdayListLabel, weekdayShort } from '../../../lib/classSchedule'
import { cn } from '../../../lib/cn'
import { slotDayCells, useClassSlotData } from './useClassSlotData'

interface InstructorClassSlotsPageProps {
  classId: string
  onNavigate: (path: string) => void
}

export function InstructorClassSlotsPage({ classId, onNavigate }: InstructorClassSlotsPageProps) {
  const { user } = useAuth()
  const { goBack } = useAppPath()
  const { board, classRow, loading, error } = useClassSlotData(classId)

  const cellsBySlot = board ? board.slots.map((slot) => ({ slot, cells: slotDayCells(board, slot) })) : []
  const totalCells = cellsBySlot.reduce((sum, row) => sum + row.cells.length, 0)
  const filledCells = cellsBySlot.reduce((sum, row) => sum + row.cells.filter((cell) => cell.swimmer).length, 0)
  const waiting = board ? unassignedSwimmers(board.swimmers) : []

  return (
    <InstructorShell activeTab="classes" onNavigate={onNavigate} instructorName={user?.fullName ?? 'Coach'} wideContent>
      <div className="flex flex-col px-margin-screen">
        <PageTopBar
          backLabel="Class"
          onBack={() => goBack(instructorClassDetailPath(classId, { from: 'classes' }))}
          action={
            classRow ? (
              <button
                type="button"
                onClick={() => onNavigate(instructorManageClassPath(classId))}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-cyan-800 shadow-sm hover:bg-slate-50"
              >
                <MaterialIcon name="group_add" size={18} />
                Roster & invite
              </button>
            ) : undefined
          }
        />

        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Loading time slots…</p>
        ) : error ? (
          <AlertMessage>{error}</AlertMessage>
        ) : !board || !classRow ? (
          <EmptyState title="Class not found" description="It may have been deleted, or it belongs to another coach." />
        ) : (
          <div className="flex flex-col gap-4 pb-10">
            <ClassContextBanner
              accent={accentForClass(classId)}
              title={board.className}
              pill="Time slots"
              subtitle={board.scheduleDetails?.trim() || 'Schedule not set'}
              wavePhase={wavePhaseFor(classId)}
              aside={
                totalCells > 0 ? (
                  <div className="rounded-lg border border-white/25 bg-white/15 px-3 py-2 text-center backdrop-blur-sm">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-white/90">Filled</span>
                    <span className="text-headline-sm font-extrabold text-white">
                      {filledCells} / {totalCells}
                    </span>
                  </div>
                ) : undefined
              }
            />

            {!board.slotIntervalMinutes || board.daysOfWeek.length === 0 || board.slots.length === 0 ? (
              <EmptyState
                title="Time slots aren't set up yet"
                description="Choose weekly days and a lesson length (for example 10 minutes) in Schedule to split this class into time slots."
                action={
                  <button
                    type="button"
                    onClick={() => onNavigate(instructorEditClassPath(classId, { from: 'classes' }))}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-cyan-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-800"
                  >
                    <MaterialIcon name="edit_calendar" size={18} />
                    Open schedule
                  </button>
                }
              />
            ) : (
              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                <SectionCard
                  title="Lesson times"
                  icon="schedule"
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
                              <span className="block font-semibold text-slate-900">
                                {formatTimeRange12h(slot.start, slot.end)}
                              </span>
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
        )}
      </div>
    </InstructorShell>
  )
}
