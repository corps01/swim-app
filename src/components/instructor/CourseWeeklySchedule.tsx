import { useMemo, useState } from 'react'
import { Button, EmptyState, MaterialIcon } from '../ui'
import { ProfileAvatar } from '../ui'
import { cn } from '../../lib/cn'
import { formatTimeRange12h, weekdayShort, type CourseTimeSlot } from '../../lib/courseSchedule'
import { formatFirstNameLastInitial } from '../../lib/personName'

export interface WeeklyScheduleCell {
  day: number
  capacity: number
  remaining: number
  swimmers: { childId: string; firstName: string; lastName: string; avatarUrl?: string | null }[]
}

export interface WeeklyScheduleRow {
  slot: CourseTimeSlot
  cells: WeeklyScheduleCell[]
}

type ScheduleFilter = 'all' | 'open' | 'assigned'
type ScheduleView = 'week' | 'list'

/** Reusable weekly grid/list for recurring course session slots. */
export function CourseWeeklySchedule({
  rows,
  onSelectCell,
  className,
}: {
  rows: WeeklyScheduleRow[]
  onSelectCell: (day: number, slotStart: string) => void
  className?: string
}) {
  const [view, setView] = useState<ScheduleView>('week')
  const [filter, setFilter] = useState<ScheduleFilter>('all')
  const days = useMemo(() => [...new Set(rows.flatMap(row => row.cells.map(cell => cell.day)))].sort((a, b) => a - b), [rows])
  const counts = useMemo(() => ({
    all: rows.length,
    open: rows.filter(row => row.cells.some(cell => cell.remaining > 0)).length,
    assigned: rows.filter(row => row.cells.some(cell => cell.swimmers.length > 0)).length,
  }), [rows])
  const visibleRows = rows.filter(row => filter === 'all' || (filter === 'open'
    ? row.cells.some(cell => cell.remaining > 0)
    : row.cells.some(cell => cell.swimmers.length > 0)))

  return (
    <section className={cn('flex flex-col gap-3', className)} aria-label="Weekly session schedule">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex h-11 items-center rounded-xl bg-slate-100 p-1" role="group" aria-label="Schedule view">
          {(['week', 'list'] as const).map(option => (
            <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)}
              className={cn('inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-800',
                view === option ? 'bg-white text-sky-800 shadow-sm' : 'text-slate-600 hover:text-slate-900')}>
              <MaterialIcon name={option === 'week' ? 'calendar_view_week' : 'view_list'} size={18} />
              {option}
            </button>
          ))}
        </div>
        <div className="inline-flex min-h-11 flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="Filter session times">
          {(['all', 'open', 'assigned'] as const).map(option => (
            <button key={option} type="button" aria-pressed={filter === option} onClick={() => setFilter(option)}
              className={cn('min-h-11 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-800',
                filter === option ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900')}>
              {option === 'all' ? 'All' : option === 'open' ? 'Has open places' : 'Has students'} <span className="font-normal text-slate-500">{counts[option]}</span>
            </button>
          ))}
        </div>
      </div>

      {visibleRows.length === 0 ? (
        <EmptyState icon="calendar_today" title={rows.length ? 'No matching Session times' : 'No Session times yet'}
          description={rows.length ? 'View the full schedule to see other times.' : 'Edit the Course schedule to add Session times.'}
          action={rows.length ? <Button onClick={() => setFilter('all')}>Show all times</Button> : undefined} />
      ) : (
        <>
          <div className="max-h-[55vh] overflow-auto overscroll-contain rounded-xl md:max-h-[min(70vh,42rem)]">
            <div className={cn('hidden rounded-xl border border-slate-100 bg-white shadow-sm md:block', view === 'week' && 'md:block', view === 'list' && 'md:hidden')}>
              <table className="w-full min-w-[640px] border-collapse text-left">
              <thead className="sticky top-0 z-10"><tr className="border-b border-slate-100 bg-slate-50">
                <th scope="col" className="w-40 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Session time</th>
                {days.map(day => <th scope="col" key={day} className="px-3 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{weekdayShort(day)}</th>)}
                <th scope="col" className="w-24 px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Open</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map(({ slot, cells }) => {
                  const totalOpen = cells.reduce((sum, cell) => sum + cell.remaining, 0)
                  return <tr key={slot.start} className="hover:bg-slate-50/70">
                    <th scope="row" className="whitespace-nowrap px-4 py-3 text-sm font-semibold tabular-nums text-slate-900">{formatTimeRange12h(slot.start, slot.end)}</th>
                    {days.map(day => {
                      const cell = cells.find(item => item.day === day)
                      return <td key={day} className="px-2 py-2">
                        {cell ? <ScheduleCellButton cell={cell} onClick={() => onSelectCell(day, slot.start)} /> : <span className="block px-3 text-center text-slate-300" aria-label="No session this day">—</span>}
                      </td>
                    })}
                    <td className="whitespace-nowrap px-4 py-3 text-right"><span className={cn('inline-flex rounded-md px-2 py-1 text-xs font-semibold tabular-nums', totalOpen > 0 ? 'bg-sky-50 text-sky-800' : 'bg-slate-100 text-slate-600')}>{totalOpen} open</span></td>
                  </tr>
                })}
              </tbody>
            </table>
          </div>
            <ul className={cn('flex flex-col gap-2.5 px-1 py-1', view === 'week' ? 'md:hidden' : 'md:flex')}>
              {visibleRows.map(({ slot, cells }) => (
                <li key={slot.start} className="rounded-xl border border-slate-100 bg-white p-3 shadow-sm">
                  <h3 className="mb-2 text-sm font-semibold tabular-nums text-slate-900">{formatTimeRange12h(slot.start, slot.end)}</h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {cells.map(cell => <ScheduleCellButton key={cell.day} cell={cell} onClick={() => onSelectCell(cell.day, slot.start)} showDay />)}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  )
}

function ScheduleCellButton({ cell, onClick, showDay = false }: {
  cell: WeeklyScheduleCell
  onClick: () => void
  showDay?: boolean
}) {
  const names = cell.swimmers.map(swimmer => formatFirstNameLastInitial(swimmer.firstName, swimmer.lastName)).join(', ')
  const available = cell.remaining > 0
  const used = Math.max(0, cell.capacity - cell.remaining)
  return <button type="button" onClick={onClick} aria-label={`${weekdayShort(cell.day)}: ${names || 'Open'}, ${used} of ${cell.capacity} places assigned, ${cell.remaining} places open`}
    className={cn('flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-800',
      !available ? 'border-primary/40 bg-primary-fixed/50 text-on-surface hover:bg-primary-fixed'
        : names ? 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100' : 'border-dashed border-slate-300 bg-slate-50 text-slate-700 hover:border-slate-500 hover:bg-slate-100')}>
    <span className="flex min-w-0 items-center gap-1.5">
      {showDay ? <span className="shrink-0 font-semibold">{weekdayShort(cell.day)}</span> : null}
      {cell.swimmers.length > 0 ? <>
        <span className="flex shrink-0 -space-x-1.5" aria-hidden="true">
          {cell.swimmers.slice(0, 2).map(swimmer => <ProfileAvatar key={swimmer.childId} firstName={swimmer.firstName} lastName={swimmer.lastName} avatarUrl={swimmer.avatarUrl} size="xs" className="ring-2 ring-white" />)}
          {cell.swimmers.length > 2 ? <span className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-700 text-[11px] font-bold text-white ring-2 ring-white">+{cell.swimmers.length - 2}</span> : null}
        </span>
        <span className="truncate font-medium">{names}</span>
      </> : <span className="inline-flex shrink-0 items-center gap-1 font-semibold"><MaterialIcon name="add" size={16} />Assign</span>}
    </span>
    <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
      {available || cell.capacity > 1 ? <span>{used}/{cell.capacity}</span> : null}
      {names && available ? <span className="inline-flex items-center gap-0.5 font-semibold text-sky-800"><MaterialIcon name="add" size={15} />Add</span> : null}
      {!available ? <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-on-primary">Full</span> : null}
    </span>
  </button>
}
