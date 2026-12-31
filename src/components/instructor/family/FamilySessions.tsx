import { useState } from 'react'
import { useAppPath } from '../../../hooks/useAppPath'
import { useLoaded } from '../../../hooks/useLoaded'
import { fetchFamilyRequests, fetchFamilySchedule, type FamilyScheduleRow } from '../../../lib/api/families'
import { instructorFamilyPath, instructorRequestsPath } from '../../../lib/appNavigation'
import { normalizeDateOnlyString } from '../../../lib/dateOnly'
import { formatAppError } from '../../../lib/errors'
import { kindLabel, requestStatus } from '../../../lib/familySchedule'
import { shiftCalendarDate } from '../../../lib/instructorCalendar'
import { billingStateLabel, clockLabel, sessionDateLabel, weekdayLabel, whenLabel, zoneLabel } from '../../../lib/scheduleText'
import { exactRosterPath } from '../../../lib/sessionRoster'
import { formatCalendarDateKey } from '../../../lib/timeZone/calendar'
import { AlertMessage, SectionCard, StatusBadge, type StatusTone } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'
import { SkeletonRows } from '../../ui/LoadingSkeleton'

const DAYS = 28
const bookingStatus: Record<string, [StatusTone, string]> = {
  pending_review: ['attention', 'Waiting for you'], approved: ['positive', 'Approved'], enrolled: ['positive', 'Enrolled'], declined: ['neutral', 'Declined'], waitlisted: ['neutral', 'Waitlisted'],
}
const words = (value: string) => value.charAt(0).toUpperCase() + value.slice(1).replaceAll('_', ' ')

function rowStatus(row: FamilyScheduleRow): [StatusTone, string] | null {
  if (row.outcome?.kind === 'no_show' && !row.outcome.corrected_at) return ['attention', 'Missed']
  if (row.cancelled) return ['neutral', 'Cancelled']
  if (row.attendance) return [row.attendance === 'present' ? 'positive' : 'neutral', words(row.attendance)]
  return row.moved ? ['attention', 'Moved'] : row.one_time ? ['neutral', 'One time'] : null
}

export function FamilySessions({ parentId, onNavigate }: { parentId: string; onNavigate: (path: string) => void }) {
  const { search, replace } = useAppPath()
  const [today] = useState(() => formatCalendarDateKey(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone))
  const from = normalizeDateOnlyString(new URLSearchParams(search).get('from') ?? '') || today, to = shiftCalendarDate(from, DAYS - 1)
  const sessions = useLoaded([parentId, from].join(), () => fetchFamilySchedule(parentId, from, to), true)
  const requests = useLoaded(parentId, () => fetchFamilyRequests(parentId), true)
  const show = (date: string) => replace(instructorFamilyPath(parentId, 'sessions') + (date === today ? '' : `?from=${date}`))
  const open = (row: FamilyScheduleRow) => row.base_date && row.base_start && !row.cancelled
    ? () => onNavigate(exactRosterPath({ class_id: row.class_id, base_date: row.base_date!, base_start: row.base_start! })) : null
  return <div className="grid min-w-0 gap-6">
    <SectionCard title="Sessions" icon="event" description={`${sessionDateLabel(from)} – ${sessionDateLabel(to)}`}
      action={<div className="flex flex-wrap gap-2">
        <ActionButton size="sm" variant="secondary" onClick={() => show(shiftCalendarDate(from, -DAYS))}>Earlier</ActionButton>
        <ActionButton size="sm" variant="secondary" disabled={from === today} onClick={() => show(today)}>Today</ActionButton>
        <ActionButton size="sm" variant="secondary" onClick={() => show(shiftCalendarDate(from, DAYS))}>Later</ActionButton></div>}>
      {sessions.error ? <div className="grid justify-items-start gap-2"><AlertMessage>{formatAppError(sessions.error)}</AlertMessage><ActionButton variant="secondary" onClick={sessions.reload}>Retry</ActionButton></div>
        : !sessions.data ? <SkeletonRows label="Loading Sessions" count={4} />
          : !sessions.data.length ? <p className="text-sm text-slate-600">No Sessions in these dates.</p>
            : <ul className="flat-list">{sessions.data.map(row => {
              const status = rowStatus(row), go = open(row)
              return <li key={[row.child_id, row.class_id, row.date, row.start, row.outcome?.id].join()} className="flex min-w-0 flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 basis-44 break-words text-sm">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-semibold text-slate-900">{sessionDateLabel(row.date)}{row.start && ` · ${clockLabel(row.start)} ${zoneLabel(row.timezone, row.starts_at)}`}</span>
                    {status && <StatusBadge tone={status[0]}>{status[1]}</StatusBadge>}</p>
                  <p>{row.student} · {row.course}</p>
                  {row.place && <p className="text-slate-600">{row.place}</p>}
                  {row.outcome && <p className="text-slate-600">{[billingStateLabel(row.outcome), row.outcome.reason].filter(Boolean).join(' · ')}</p>}
                </div>
                {go && <ActionButton variant="ghost" size="sm" aria-label={`Open Session: ${row.student}, ${sessionDateLabel(row.date)}`} onClick={go}>Open Session</ActionButton>}
              </li>
            })}</ul>}
    </SectionCard>
    {Boolean(sessions.data || sessions.error) && <SectionCard title="Requests" icon="inbox">
      {requests.error ? <div className="grid justify-items-start gap-2"><AlertMessage>{formatAppError(requests.error)}</AlertMessage><ActionButton variant="secondary" onClick={requests.reload}>Retry</ActionButton></div>
        : !requests.data ? <SkeletonRows label="Loading requests" count={2} />
          : !requests.data.changes.length && !requests.data.bookings.length ? <p className="text-sm text-slate-600">No requests from this family.</p>
            : <ul className="flat-list">{[
              ...requests.data.changes.map(r => ({ id: r.id, at: r.created_at, title: kindLabel[r.kind], status: [requestStatus[r.status].tone, r.status === 'pending' ? 'Waiting for you' : requestStatus[r.status].label] as [StatusTone, string],
                lines: r.items.slice(0, 4).map(i => `${i.student} · ${i.course}${i.after ? ` · ${i.before ? `${whenLabel(i.before)} to ` : ''}${whenLabel(i.after)}` : ''}`).concat(r.items.length > 4 ? [`and ${r.items.length - 4} more`] : []), note: r.note, pending: r.status === 'pending' })),
              ...requests.data.bookings.map(b => ({ id: b.id, at: b.created_at, title: 'Weekly booking', status: bookingStatus[b.status] ?? (['neutral', words(b.status)] as [StatusTone, string]),
                lines: [`${b.student} · ${b.course} · ${weekdayLabel(b.day)}s · ${clockLabel(b.start)}`], note: b.note, pending: b.status === 'pending_review' })),
            ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).map(row => <li key={row.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1 basis-44 break-words text-sm">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="font-semibold text-slate-900">{row.title}</span><StatusBadge tone={row.status[0]}>{row.status[1]}</StatusBadge></p>
                {row.lines.map(line => <p key={line}>{line}</p>)}
                {row.note && <p className="text-slate-600">“{row.note}”</p>}
                <p className="text-slate-600">Sent {new Date(row.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</p>
              </div>
              {row.pending && <ActionButton size="sm" aria-label={`Review request: ${row.lines[0]}`} onClick={() => onNavigate(instructorRequestsPath({ request: row.id }))}>Review</ActionButton>}
            </li>)}</ul>}
    </SectionCard>}
  </div>
}
