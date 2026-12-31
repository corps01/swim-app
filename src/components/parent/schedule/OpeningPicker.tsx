import { useLoaded } from '../../../hooks/useLoaded'
import { fetchSessionOpenings, type SessionOpening } from '../../../lib/api/schedule'
import { adjacency, fetchOpeningRange, openingProblem, scheduleError, type Draft, type Pick } from '../../../lib/familySchedule'
import { shiftCalendarDate } from '../../../lib/instructorCalendar'
import { clockLabel, problemText, sessionDateLabel, zoneLabel } from '../../../lib/scheduleText'
import { cn } from '../../../lib/cn'
import { AlertMessage, EmptyState, Input, MaterialIcon } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'
import { SkeletonRows } from '../../ui/LoadingSkeleton'
import { timeButton } from './timeButton'

/** Openings for one student, a week at a time. */
export function OpeningPicker({ draft, childId, courseId, today, names, onPick, onWeek }: {
  draft: Draft; childId: string; courseId: string; today: string
  names: Map<string, string>
  onPick: (pick: Pick, opening: SessionOpening) => void
  onWeek: (week: string) => void
}) {
  const week = draft.week && draft.week > today ? draft.week : today, end = shiftCalendarDate(week, 6)
  const { data, error, loading, reload } = useLoaded([courseId, childId, week].join(), () => fetchSessionOpenings(courseId, childId, week, end), true)
  const empty = data?.length === 0
  const later = useLoaded(empty ? [courseId, childId, end].join() : null, () => fetchOpeningRange((from, to) => fetchSessionOpenings(courseId, childId, from, to), end, shiftCalendarDate(end, 180)))
  const mine = (o: SessionOpening) => ({ child: childId, course: courseId, on: o.base_date, start: o.base_start })
  const others = draft.picks.filter(p => p.child !== childId && p.course === courseId)
  const days = new Map<string, SessionOpening[]>()
  for (const opening of data ?? []) days.set(opening.date, [...(days.get(opening.date) ?? []), opening])
  const places = new Set(data?.map(o => o.place))
  const shared = data?.length && data.every(o => { const why = openingProblem(o, draft); return why && why === openingProblem(data[0], draft) }) ? openingProblem(data[0], draft) : null

  return <div className="grid gap-4">
    <div className="flex flex-wrap items-end gap-2">
      <Input id="schedule-week" type="date" label="Week starting" min={today} value={week} onChange={event => { if (event.target.value) onWeek(event.target.value) }} className="w-44" />
      <div className="flex gap-2">
        <ActionButton variant="secondary" aria-label="Earlier week" className="px-3" disabled={week <= today} onClick={() => { const earlier = shiftCalendarDate(week, -7); onWeek(earlier > today ? earlier : today) }}><MaterialIcon name="chevron_left" size={20} /></ActionButton>
        <ActionButton variant="secondary" aria-label="Later week" className="px-3" onClick={() => onWeek(shiftCalendarDate(week, 7))}><MaterialIcon name="chevron_right" size={20} /></ActionButton>
      </div>
    </div>
    <div className="grid gap-4" aria-busy={loading} aria-live="polite">
      {error ? <div className="grid justify-items-start gap-2"><AlertMessage>{scheduleError(error)}</AlertMessage><ActionButton variant="secondary" size="sm" disabled={loading} onClick={reload}>Try again</ActionButton></div>
        : !data ? <SkeletonRows label="Finding open times" />
          : empty ? <EmptyState icon="event_busy" title={`No open times from ${sessionDateLabel(week)} to ${sessionDateLabel(end)}`}
            description={later.data ? later.data.length ? `The next one is ${sessionDateLabel(later.data[0].date)}.` : 'Nothing is open in the next six months.' : later.error ? undefined : 'Looking for the next one…'}
            action={later.data?.length ? <ActionButton onClick={() => onWeek(later.data![0].date)}>Go to {sessionDateLabel(later.data[0].date)}</ActionButton> : undefined} />
            : shared ? <EmptyState icon="event_busy" title={problemText(shared)} />
              : <>
                <p className="text-sm text-on-surface-variant">{[places.size === 1 && [...places][0], `Times in ${zoneLabel(data[0].timezone, data[0].starts_at)}`].filter(Boolean).join(' · ')}</p>
                {[...days].map(([date, openings]) => {
                  const blocked = new Map<string, string[]>()
                  const free = openings.filter(o => {
                    const taken = others.filter(p => p.on === o.base_date && p.start === o.base_start)
                    const why = openingProblem(o, draft), text = why ? problemText(why) : taken.length >= o.open ? `${names.get(taken[0].child)} has the last place.` : null
                    if (text) blocked.set(text, [...(blocked.get(text) ?? []), clockLabel(o.start)])
                    return !text
                  })
                  return <section key={date} className="grid gap-2" aria-label={sessionDateLabel(date)}>
                    <h3 className="font-semibold">{sessionDateLabel(date)}</h3>
                    {free.length > 0 && <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {free.map(opening => {
                        const pick = mine(opening), selected = draft.picks.some(p => p.child === childId && p.course === courseId && p.on === pick.on && p.start === pick.start)
                        const near = adjacency(opening, others.flatMap(p => { const o = data.find(x => x.base_date === p.on && x.base_start === p.start); return o?.date === date ? [{ name: names.get(p.child) ?? '', start: o.start, end: o.end }] : [] }))
                        return <button key={opening.base_date + opening.base_start} type="button" aria-pressed={selected} className={timeButton(selected)} onClick={() => onPick(pick, opening)}>
                          <span className="block">{clockLabel(opening.start)}</span>
                          <span className={cn('block text-xs font-normal', selected ? 'text-white' : 'text-on-surface-variant')}>{near ?? (places.size > 1 ? opening.place : opening.open > 99 ? 'Open' : `${opening.open} ${opening.open === 1 ? 'place' : 'places'}`)}</span>
                        </button>
                      })}
                    </div>}
                    {[...blocked].map(([why, times]) => <p key={why} className="text-sm text-on-surface-variant">{times.join(', ')}: {why}</p>)}
                  </section>
                })}
              </>}
    </div>
  </div>
}
