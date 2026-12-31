import { useCallback } from 'react'
import { useCalendarQuery } from '../../../hooks/useCalendarQuery'
import { fetchSessionOpenings, type SessionKey, type SessionOpening } from '../../../lib/api/schedule'
import { shiftCalendarDate } from '../../../lib/instructorCalendar'
import { clockLabel, problemText, sessionDateLabel, zoneLabel } from '../../../lib/scheduleText'
import { cn } from '../../../lib/cn'
import { AlertMessage, MaterialIcon } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'
import { SkeletonRows } from '../../ui/LoadingSkeleton'

/** Open Sessions in one Course, a week at a time. `moving` is the student's current Session, which is given up by the change. */
export function SessionOpenings({ courseId, childId, from, today, moving, selected, onFrom, onSelect }: {
  courseId: string; childId: string; from: string; today: string; moving?: SessionKey & { date: string }
  selected?: { date: string; start: string }; onFrom: (date: string) => void; onSelect: (opening: SessionOpening) => void
}) {
  const load = useCallback(() => fetchSessionOpenings(courseId, childId, from, shiftCalendarDate(from, 6)), [courseId, childId, from])
  const key = `${courseId}:${childId}:${from}`, { data, error, invalidate } = useCalendarQuery(key, load)
  // These two reasons can come from the Session being given up. The review checks them again without it.
  const problem = (o: SessionOpening) => moving && ((o.problem === 'already_booked' && courseId === moving.classId && o.date === moving.date) || o.problem === 'overlap') ? null : o.problem
  const list = data?.filter(o => !(moving && courseId === moving.classId && o.base_date === moving.baseDate && o.base_start === moving.baseStart))
  return <section aria-label="Open Sessions" className="grid gap-3">
    <div className="flex flex-wrap items-end gap-2">
      <ActionButton variant="secondary" className="px-3" aria-label="Previous week" disabled={from <= today} onClick={() => onFrom([shiftCalendarDate(from, -7), today].sort()[1])}><MaterialIcon name="chevron_left" size={20}/></ActionButton>
      <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-semibold text-slate-900 sm:max-w-52">Week from
        <input type="date" min={today} value={from} onChange={event => { if (event.target.value >= today) onFrom(event.target.value) }} className="h-11 w-full min-w-0 rounded-lg border border-control-border bg-surface px-3 text-base font-normal"/></label>
      <ActionButton variant="secondary" className="px-3" aria-label="Next week" onClick={() => onFrom(shiftCalendarDate(from, 7))}><MaterialIcon name="chevron_right" size={20}/></ActionButton>
    </div>
    {error ? <div className="flex flex-col items-start gap-2"><AlertMessage>{error}</AlertMessage><ActionButton variant="secondary" onClick={() => invalidate(k => k === key)}>Try again</ActionButton></div>
      : !list ? <SkeletonRows label="Loading open Sessions" count={3}/>
        : !list.length ? <p className="py-2 text-sm text-slate-600">No open Sessions from {sessionDateLabel(from)} to {sessionDateLabel(shiftCalendarDate(from, 6))}. Try another week.</p>
          : <div className="grid gap-4">{[...new Set(list.map(o => o.date))].map(date => <fieldset key={date}>
            <legend className="mb-2 text-sm font-bold text-slate-900">{sessionDateLabel(date)}</legend>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{list.filter(o => o.date === date).map(o => {
              const why = problem(o), active = selected?.date === o.base_date && selected.start === o.base_start
              return <button key={`${o.base_date}:${o.base_start}`} type="button" aria-pressed={active} disabled={Boolean(why)} onClick={() => onSelect(o)}
                className={cn('min-h-11 rounded-lg border px-3 py-2 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary', active ? 'border-primary bg-primary text-white' : why ? 'border-transparent bg-slate-50 text-slate-600' : 'border-control-border bg-surface text-slate-900 hover:bg-surface-dim')}>
                <span className="block font-semibold">{clockLabel(o.start)} to {clockLabel(o.end)} {zoneLabel(o.timezone, o.starts_at)}</span>
                <span className="block text-xs">{o.place || 'Location not set'}{why ? '' : ` · ${o.open >= 1000 ? 'No limit' : `${o.open} open`}`}</span>
                {why && <span className="block text-xs">{problemText(why)}</span>}
              </button>
            })}</div>
          </fieldset>)}</div>}
  </section>
}
