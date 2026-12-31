import { useStudentWords } from '../../contexts/useStudentWords'
import { timeZoneLabel } from '../../lib/timeZone/calendar'
import type { useEnrollmentSeason } from '../../hooks/useEnrollmentSeason'
import type { EnrollmentSeason } from '../../lib/api/enrollmentSeason'
import { formatDateOnlyForDisplay } from '../../lib/dateOnly'
import { formatTime12h } from '../../lib/courseSchedule'
import { ActionButton as Button } from '../ui/ActionButton'
import { Popup } from '../ui'

export function EnrollmentSeasonPreview({season, assigned, failed, retry}: ReturnType<typeof useEnrollmentSeason>) {
  if (failed) return (
    <div role="alert" className="text-sm text-slate-700">
      Couldn’t confirm the season schedule.
      <Button type="button" variant="ghost" onClick={retry}>Retry schedule</Button>
    </div>
  )
  if (season === undefined) return <p role="status" className="min-h-28 text-sm">Checking season dates…</p>
  if (!season) return <p className="text-sm">Your instructor hasn’t set season dates yet.</p>
  return <SeasonSummary season={season} assigned={assigned} />
}

export function SeasonSummary({season, assigned}: {season: EnrollmentSeason; assigned: boolean}) {
  const words = useStudentWords()
  const {from, until, sessions, cancelled, timezone} = season
  const remaining = sessions.filter(item => item.upcoming).length
  const unit = assigned ? 'session' : 'course day'
  const total = sessions.length
  return (
    <section aria-label="Season schedule" className="loaded-content flat-section grid min-w-0 gap-2 text-sm text-slate-700">
      <div aria-live="polite" className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold text-slate-900">
          {formatDateOnlyForDisplay(from)} – {until ? formatDateOnlyForDisplay(until) : 'ongoing'}
        </h3>
        {until && <strong className="text-sky-900">{total} {unit}{total === 1 ? '' : 's'} this season</strong>}
      </div>
      {assigned ? <p className="text-xs">Local times in {timeZoneLabel(timezone)}</p>
        : <p>These are course dates. Your {words.one}’s schedule depends on the time assigned.</p>}
      {!until ? <p>The total will be available once the instructor sets an end date.</p> : (
        <>
          {remaining < total && <p>{remaining} remaining this season.</p>}
          {cancelled > 0 && <p>{cancelled} cancelled {cancelled === 1 ? 'date' : 'dates'} excluded.</p>}
          {total > 0 && <Popup title={assigned ? 'Session dates and times' : 'Course dates'}
            description={assigned ? `Local times in ${timeZoneLabel(timezone)}` : undefined}
            trigger={open => <Button type="button" variant="secondary" className="justify-self-start" onClick={open}>{assigned ? 'View all dates and times' : 'View all course dates'}</Button>}>
            <ul className="divide-y divide-slate-100 text-sm" aria-label="Season dates">
              {sessions.map(item => (
                <li key={item.date} className="flex flex-wrap justify-between gap-1 py-2 tabular-nums">
                  <time dateTime={item.date}>{formatDateOnlyForDisplay(item.date)}</time>
                  {assigned && <span>{item.changed && 'Updated · '}{formatTime12h(item.start)}</span>}
                </li>
              ))}
            </ul>
          </Popup>}
        </>
      )}
    </section>
  )
}
