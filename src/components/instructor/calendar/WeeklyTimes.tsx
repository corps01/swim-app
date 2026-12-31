import { useCallback } from 'react'
import { useCalendarQuery } from '../../../hooks/useCalendarQuery'
import { fetchSlotAvailability } from '../../../lib/api/courseSlots'
import type { InstructorCourse } from '../../../lib/api/courses'
import { fetchInstructorSessions } from '../../../lib/api/schedule'
import { shiftCalendarDate } from '../../../lib/instructorCalendar'
import { clockLabel, weekdayLabel } from '../../../lib/scheduleText'
import { isoWeekdayFromDateKey } from '../../../lib/timeZone/calendar'
import { cn } from '../../../lib/cn'
import { AlertMessage } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'
import { SkeletonRows } from '../../ui/LoadingSkeleton'

/** The Course's weekly times. `showOpen` is for a lasting place; a block of dates checks each date instead. */
export function WeeklyTimes({ course, today, selected, showOpen, onSelect }: {
  course: InstructorCourse; today: string; selected?: { day: number; start: string }; showOpen: boolean; onSelect: (day: number, start: string) => void
}) {
  const load = useCallback(async () => course.slot_interval_minutes ? fetchSlotAvailability(course.courseCode)
    : [...new Map((await fetchInstructorSessions(today, shiftCalendarDate(today, 6), course.id)).map(s => [`${s.base_date}`, { day: isoWeekdayFromDateKey(s.base_date), start: s.base_start, remaining: s.open ?? 1 }])).values()],
  [course, today])
  const { data, error, invalidate } = useCalendarQuery(course.id, load)
  if (error) return <div className="flex flex-col items-start gap-2"><AlertMessage>{error}</AlertMessage><ActionButton variant="secondary" onClick={() => invalidate(() => true)}>Try again</ActionButton></div>
  if (!data) return <SkeletonRows label="Loading weekly times" count={3}/>
  if (!data.length) return <p className="py-2 text-sm text-slate-600">This Course has no weekly times.</p>
  return <div className="grid gap-4">{[...new Set(data.map(slot => slot.day))].sort().map(day => <fieldset key={day}>
    <legend className="mb-2 text-sm font-bold text-slate-900">{weekdayLabel(day)}</legend>
    <div className="flex flex-wrap gap-2">{data.filter(slot => slot.day === day).map(slot => {
      const active = selected?.day === day && selected.start === slot.start, full = showOpen && slot.remaining < 1
      return <button key={slot.start} type="button" aria-pressed={active} disabled={full} onClick={() => onSelect(day, slot.start)}
        className={cn('min-h-11 rounded-lg border px-3 py-2 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary', active ? 'border-primary bg-primary text-white' : full ? 'border-transparent bg-slate-50 text-slate-600' : 'border-control-border bg-surface text-slate-900 hover:bg-surface-dim')}>
        <span className="font-semibold">{clockLabel(slot.start)}</span>{showOpen && <span className="text-xs"> · {full ? 'Full' : `${slot.remaining} open`}</span>}
      </button>
    })}</div>
  </fieldset>)}</div>
}
