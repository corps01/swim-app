import { ActionButton } from '../../ui/ActionButton'
import { timeZoneLabel } from '../../../lib/timeZone/calendar'
import { CalendarEmpty } from './CalendarEmpty'
import type { CalendarSession, InstructorCalendarView } from '../../../lib/instructorCalendar'
import { calendarDateLabel, calendarDates, calendarRange, calendarSessionReadiness, calendarSessionInstant, calendarSessionZoneLabel, collapseCancelledCalendarSessions, groupCalendarOpenSessions, isAssignableCalendarSession } from '../../../lib/instructorCalendar'
import { formatTime12h, formatTimeRange12h } from '../../../lib/courseSchedule'
import { cn } from '../../../lib/cn'
import { Popup } from '../../ui'
import type { CalendarActions, CalendarStatusProps } from './DaySchedule'

function WeekOpenTimes({ sessions, onAssign, onOpen, onChange, showZone }: {
  sessions: CalendarSession[]; showZone: boolean
} & Pick<CalendarActions, 'onAssign' | 'onOpen' | 'onChange'>) {
  const first = sessions[0], last = sessions.at(-1)!
  const open = sessions.filter(s => isAssignableCalendarSession(s)).reduce((n, s) => n + (s.remaining ?? 0), 0)
  return <Popup title={first.courseName} description={`${calendarDateLabel(first.date, { weekday: 'long', month: 'short', day: 'numeric' })} · ${formatTimeRange12h(first.start, last.end)}`}
    trigger={show => <button type="button" onClick={show} className="flex min-h-16 w-full flex-col justify-center rounded-lg border border-dashed border-slate-300 bg-white px-2 py-1.5 text-left hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-800">
      <span className="text-[11px] leading-4 text-slate-500">{formatTimeRange12h(first.start, last.end)}{showZone && ` ${calendarSessionZoneLabel(first)}`}</span>
      <strong className="break-words text-xs leading-4 text-sky-800">{first.courseName}</strong>
      <span className="mt-1 text-[11px] font-semibold leading-3 text-sky-800"><span>{sessions.length} times · {open ? `${open} open` : 'Unassigned'}</span></span>
    </button>}>
    {close => <div className="divide-y divide-border">{sessions.map(session => (
      <div key={session.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <span className="text-sm font-semibold">{formatTimeRange12h(session.start, session.end)}</span>
        <div className="flex flex-wrap gap-1">
          <ActionButton variant="secondary" size="sm" onClick={() => {
            close()
            if (isAssignableCalendarSession(session)) onAssign(session)
            else onOpen(session)
          }}>{isAssignableCalendarSession(session) ? `Assign · ${session.remaining} open` : 'View'}</ActionButton>
          {onChange && <ActionButton variant="ghost" size="sm" onClick={() => { close(); onChange(session) }}>Change</ActionButton>}
        </div>
      </div>
    ))}</div>}
  </Popup>
}

export function WeeklyCalendar({ sessions, date, onDate, onOpen, onAssign, onChange, status, availableOnly }: {
  sessions: CalendarSession[]; date: string; onDate: (date: string) => void
  status: CalendarStatusProps; availableOnly: boolean
} & Pick<CalendarActions, 'onOpen' | 'onAssign' | 'onChange'>) {
  const range = calendarRange('week', date), dates = calendarDates(range.start, range.end)
  const zones = [...new Set(sessions.map(s => s.timezone))]
  const rows = collapseCancelledCalendarSessions(sessions)
  if (!sessions.length) return <CalendarEmpty week />
  return <section className="hidden overflow-x-auto overscroll-x-contain md:block" aria-label="Weekly calendar">
    <div className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-100 px-4 py-2 text-xs text-slate-500">
      <span>{zones.length === 1 ? `Times in ${timeZoneLabel(zones[0])}` : 'Location times · time zone shown per Session'}</span>
      <span>{availableOnly ? 'Open recurring places' : 'Sessions in time order'}</span>
    </div>
    <div className="grid min-w-[56rem] grid-cols-7 divide-x divide-slate-100">
      {dates.map(d => {
        const daily = rows.filter(s => s.date === d).sort((a, b) => calendarSessionInstant(a) - calendarSessionInstant(b) || a.courseName.localeCompare(b.courseName))
        const remaining = daily.filter(s => isAssignableCalendarSession(s)).reduce((n, s) => n + (s.remaining ?? 0), 0)
        return <div key={d} className={cn('min-w-0', d === date && 'bg-sky-50/30')}>
          <button type="button" aria-pressed={d === date} onClick={() => onDate(d)}
            aria-label={`${calendarDateLabel(d, { weekday: 'long', month: 'short', day: 'numeric' })}, ${remaining} open places`}
            className={cn('flex min-h-16 w-full flex-col items-center justify-center gap-0.5 border-b border-slate-100 py-2 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-800', d === date ? 'bg-sky-50 text-sky-800' : 'text-slate-600 hover:bg-slate-50')}>
            <span className="flex items-center gap-1"><span>{calendarDateLabel(d, { weekday: 'short' })}</span><strong className={cn('grid size-7 place-items-center rounded-lg text-sm', d === date && 'bg-primary text-white')}>{Number(d.slice(8))}</strong></span>
            <span className={cn('text-[11px]', remaining ? 'font-semibold text-sky-800' : 'text-slate-400')}>{remaining ? `${remaining} open` : '—'}</span>
          </button>
          <div className="space-y-1.5 p-1.5">
            {!daily.length && <p className="py-3 text-center text-[11px] text-slate-400">No Sessions</p>}
            {groupCalendarOpenSessions(daily).sort((a, b) => calendarSessionInstant(a[0]) - calendarSessionInstant(b[0])).map(group => {
              if (group.length > 1) return <WeekOpenTimes key={group[0].id} sessions={group} showZone={zones.length > 1} onAssign={onAssign} onOpen={onOpen} onChange={onChange}/>
              const s = group[0], vacant = isAssignableCalendarSession(s), empty = !s.childIds.length
              const full = !s.cancelled && s.capacity != null && s.childIds.length >= s.capacity
              const readiness = s.date === date ? calendarSessionReadiness(s, status.agenda) : null
              const known = readiness?.known && !status.checking && !status.agendaError
              const flagged = known && readiness.flagged.length > 0
              const missing = known ? readiness.missingBuds.length : 0
              const failed = s.date === date && !status.remindersLoading && !status.reminderError
                ? status.reminders.filter(r => r.courseId === s.courseId && s.childIds.includes(r.childId)).reduce((n, r) => n + r.failed, 0) : 0
              const label = `${s.courseName}, ${calendarDateLabel(s.date, { weekday: 'long', month: 'short', day: 'numeric' })}, ${formatTimeRange12h(s.start, s.end)} ${s.timezone}, ${s.childIds.length} assigned${s.capacity == null ? '' : ` of ${s.capacity}`}${vacant ? `, ${s.remaining} open places` : ''}${s.cancelled ? ', cancelled' : ''}`
              const issue = flagged ? `${readiness.flagged.length} to review` : missing ? `${missing} ${missing === 1 ? 'check-in' : 'check-ins'} missing` : null
              return <article key={`${s.id}:${d}`} aria-label={label} title={`${label} · ${s.location}`}
                className={cn('min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm', empty && vacant && 'border-dashed border-slate-300', s.cancelled && 'bg-slate-50')}>
                <button type="button" onClick={() => empty && vacant ? onAssign(s) : onOpen(s)} aria-label={empty && vacant ? `Assign student · ${label}` : `Open Session · ${label}`}
                  className="min-h-16 w-full min-w-0 px-2 py-1.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-800">
                  <span className="block text-[11px] leading-4 text-slate-500">{formatTime12h(s.start)}{zones.length > 1 && ` ${calendarSessionZoneLabel(s)}`}</span>
                  <strong className="line-clamp-2 block break-words text-xs leading-4 text-sky-800">{s.courseName}</strong>
                  <span className={cn('mt-0.5 inline-flex max-w-full items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] leading-3', s.cancelled ? 'bg-slate-100 text-slate-600' : empty && vacant ? 'bg-amber-50 font-semibold text-amber-800' : full ? 'bg-slate-100 font-semibold text-slate-700' : 'bg-sky-50 font-semibold text-sky-800')}>{s.cancelled ? 'Cancelled' : empty && vacant ? `${s.remaining} open` : full ? `Full · ${s.childIds.length}/${s.capacity}` : `${s.childIds.length}${s.capacity == null ? '' : `/${s.capacity}`} assigned`}</span>
                  {!s.cancelled && issue && <span className={cn('mt-1 inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold leading-3', flagged ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800')}>{issue}</span>}
                  {!s.cancelled && failed > 0 && <span className="mt-1 block text-[11px] font-semibold leading-3 text-red-800">{failed} {failed === 1 ? 'reminder' : 'reminders'} not delivered</span>}
                </button>
                {vacant && !empty && <button type="button" onClick={() => onAssign(s)} aria-label={`Assign student · ${label}`} className="min-h-11 w-full border-t border-dashed border-slate-200 px-1 text-[11px] font-semibold text-sky-800 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-800">+{s.remaining} open</button>}
                {onChange && <ActionButton variant="ghost" size="sm" className="w-full px-1"
                  aria-label={`Change Session · ${label}`} onClick={() => onChange(s)}>Change</ActionButton>}
              </article>
            })}
          </div>
        </div>
      })}
    </div>

  </section>
}

export function MonthlyCalendar({ date, sessions, onDate }: { date: string; sessions: CalendarSession[]; onDate: (date: string) => void }) {
  const range = calendarRange('month', date), dates = calendarDates(range.start, range.end)
  return <section className="border-b border-slate-100 overflow-x-auto bg-white p-1 sm:p-3 lg:border-b-0 lg:border-r" aria-label="Month calendar">
    <div className="grid grid-cols-7 gap-0.5 sm:gap-2 border-b border-slate-200/80">{dates.slice(0, 7).map(d => <span key={d} className="py-1 text-center text-[11px] font-semibold uppercase text-slate-500">{calendarDateLabel(d, { weekday: 'narrow' })}</span>)}</div>
    <div className="grid grid-cols-7 gap-0.5 sm:gap-2">{dates.map(d => {
      const scheduled = sessions.filter(s => s.date === d && !s.cancelled && s.childIds.length > 0)
      const remaining = sessions.filter(s => s.date === d && isAssignableCalendarSession(s)).reduce((n, s) => n + (s.remaining ?? 0), 0)
      const cancelled = sessions.some(s => s.date === d && s.cancelled)
      const adjacent = d.slice(0, 7) !== date.slice(0, 7), weekend = [0, 6].includes(new Date(`${d}T12:00:00`).getDay())
      return <button type="button" key={d} aria-pressed={date === d} onClick={() => onDate(d)} aria-label={`${calendarDateLabel(d, { weekday: 'long', month: 'long', day: 'numeric' })}, ${scheduled.length} assigned Sessions, ${remaining} open places${cancelled ? ', cancellation' : ''}`}
        className={cn('flex min-h-20 !min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-xs transition-colors', adjacent ? 'bg-slate-50 text-slate-400' : 'bg-sky-50 text-slate-800', date === d && 'bg-primary text-white', !date || 'hover:shadow-sm')}>
        <strong className="text-sm">{Number(d.slice(8))}</strong>
        {remaining > 0 ? <span className={cn('rounded-full px-0.5 sm:px-2 py-0.5 text-[11px] font-semibold leading-4', date === d ? 'bg-[#FFFDF9] text-primary' : 'text-sky-800')}>{remaining} open</span> : scheduled.length > 0 ? <span className={cn('text-[11px] font-semibold leading-4', date === d ? 'text-sky-100' : weekend ? 'text-sky-800' : 'text-sky-700')}>{scheduled.length}</span> : <span className={cn('text-[11px] leading-4', date === d ? 'text-white/60' : 'text-slate-400')}>—</span>}
        {cancelled && <span className="text-[11px] leading-3"><span className="sm:hidden" aria-label="Cancelled">×</span><span className="hidden sm:inline">Cancelled</span></span>}
      </button>
    })}</div>
  </section>
}

export function CalendarViewPicker({ view, onChange }: { view: InstructorCalendarView; onChange: (view: InstructorCalendarView) => void }) {
  return <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="Calendar view">{(['day', 'week', 'month'] as const).map(v => <button type="button" key={v} aria-pressed={v === view} onClick={() => onChange(v)} className={cn('min-h-11 rounded-lg px-2 text-sm sm:px-3 font-semibold transition-colors', v === view ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:bg-white/70')}>{v[0].toUpperCase() + v.slice(1)}</button>)}</div>
}
