import { useLoaded } from '../../../hooks/useLoaded'
import { fetchSessionOpenings } from '../../../lib/api/schedule'
import { adjacency, blockDates, fetchOpeningRange, scheduleError, weeklyOptions, type Draft, type Pick } from '../../../lib/familySchedule'
import { shiftCalendarDate } from '../../../lib/instructorCalendar'
import { clockLabel, sessionDateLabel, weekdayLabel, zoneLabel } from '../../../lib/scheduleText'
import { cn } from '../../../lib/cn'
import { AlertMessage, EmptyState, Input } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'
import { CheckboxField } from '../../ui/CheckboxField'
import { SkeletonRows } from '../../ui/LoadingSkeleton'
import { timeButton } from './timeButton'

/** Weekly times, open-ended or between two dates. Both are worked out from the dates that are really open. */
export function WeeklyPicker({ draft, childId, courseId, today, names, onPick, onRange, onSkip }: {
  draft: Draft; childId: string; courseId: string; today: string
  names: Map<string, string>
  /** `closed` lists the dates of a block that cannot be booked. */
  onPick: (pick: Pick, closed: string[]) => void
  onRange: (from: string, until: string) => void
  onSkip: (date: string, out: boolean) => void
}) {
  const block = draft.kind === 'block'
  const from = draft.from ?? today, until = draft.until ?? shiftCalendarDate(today, 62)
  const valid = until >= from && until <= shiftCalendarDate(from, 366)
  const { data, error, loading, reload } = useLoaded(valid ? [courseId, childId, from, until].join() : null, () => fetchOpeningRange((a, b) => fetchSessionOpenings(courseId, childId, a, b), from, until), true)
  const options = weeklyOptions(data ?? [], draft).filter(o => !(draft.original?.weekly && o.day === draft.original.day && o.start === draft.original.start))
  const others = draft.picks.filter(p => p.child !== childId && p.course === courseId)
  const mine = draft.picks.filter(p => p.child === childId && p.course === courseId)

  return <div className="grid gap-4">
    {block && <div className="grid grid-cols-2 gap-3 sm:max-w-md">
      <Input id="block-from" type="date" label="From" min={today} value={from} onChange={e => { if (e.target.value) onRange(e.target.value, until) }} />
      <Input id="block-until" type="date" label="Until" min={from} max={shiftCalendarDate(from, 366)} value={until} onChange={e => { if (e.target.value) onRange(from, e.target.value) }} />
    </div>}
    <div className="grid gap-4" aria-busy={loading} aria-live="polite">
      {!valid ? <AlertMessage>Choose an end date after the start, within one year.</AlertMessage>
        : error ? <div className="grid justify-items-start gap-2"><AlertMessage>{scheduleError(error)}</AlertMessage><ActionButton variant="secondary" size="sm" disabled={loading} onClick={reload}>Try again</ActionButton></div>
          : !data ? <SkeletonRows label="Finding open times" />
            : !options.length ? <EmptyState icon="event_busy" title="No open weekly times" description={block ? 'Try other dates, or book one Session at a time.' : 'Look for a one-time Session, or ask the instructor.'} />
              : <>
                <p className="text-sm text-on-surface-variant">Times in {zoneLabel(data[0].timezone, data[0].starts_at)}</p>
                {[...new Set(options.map(o => o.day))].map(day => <section key={day} className="grid gap-2" aria-label={weekdayLabel(day)}>
                  <h3 className="font-semibold">{weekdayLabel(day)}s</h3>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{options.filter(o => o.day === day).map(option => {
                    const pick = { child: childId, course: courseId, on: String(day), start: option.start }
                    const selected = mine.some(p => p.on === pick.on && p.start === pick.start)
                    const dates = block ? blockDates(draft, day) : [], open = new Set(option.dates.map(o => o.base_date))
                    const near = adjacency(option, others.filter(p => p.on === pick.on).map(p => ({ name: names.get(p.child) ?? '', start: p.start, end: options.find(o => o.day === day && o.start === p.start)?.end })))
                    return <button key={option.start} type="button" aria-pressed={selected} className={timeButton(selected)} onClick={() => onPick(pick, dates.filter(d => !open.has(d)))}>
                      <span className="block">{clockLabel(option.start)}</span>
                      <span className={cn('block text-xs font-normal', selected ? 'text-white' : 'text-on-surface-variant')}>
                        {[near, block ? `${dates.filter(d => open.has(d)).length} of ${dates.length} dates open` : `Next open ${sessionDateLabel(option.dates[0].date)}`].filter(Boolean).join(' · ')}</span>
                    </button>
                  })}</div>
                  {block && mine.filter(pick => pick.on === String(day)).map(pick => {
                    const open = new Map(options.find(o => String(o.day) === pick.on && o.start === pick.start)?.dates.map(o => [o.base_date, o]))
                    return <fieldset key={pick.on + pick.start} className="grid gap-1 rounded-2xl bg-surface-container-low p-card-padding">
                      <legend className="contents"><span className="font-semibold">{weekdayLabel(Number(pick.on))}s at {clockLabel(pick.start)} for {names.get(childId)}</span></legend>
                      <div className="grid sm:grid-cols-2">{blockDates(draft, Number(pick.on)).map(date => {
                        const opening = open.get(date)
                        return opening ? <CheckboxField key={date} checked={!draft.skip.includes(`${childId}~${date}`)} onChange={keep => onSkip(date, !keep)}>
                          {sessionDateLabel(opening.date)}{opening.date !== date || opening.start !== pick.start ? `, moved to ${clockLabel(opening.start)}` : ''}</CheckboxField>
                          : <p key={date} className="flex min-h-11 items-center gap-3 text-sm text-on-surface-variant"><span aria-hidden="true" className="w-5 text-center">–</span><span><s>{sessionDateLabel(date)}</s> Not available</span></p>
                      })}</div>
                    </fieldset>
                  })}
                </section>)}
              </>}
    </div>
  </div>
}
