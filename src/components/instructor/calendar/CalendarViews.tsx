import { useStudentWords } from '../../../contexts/useStudentWords'
import { useState } from 'react'
import { ActionButton } from '../../ui/ActionButton'
import { timeZoneLabel } from '../../../lib/timeZone/calendar'
import { zonedWallTimeToUtc } from '../../../lib/timeZone/zonedTime'
import { CalendarEmpty } from './CalendarEmpty'
import type { InstructorAgenda } from '../../../lib/api/agenda'
import type { CalendarSession, InstructorCalendarView } from '../../../lib/instructorCalendar'
import { calendarDateLabel, calendarDates, calendarOccupancyLabel, calendarRange, calendarSessionReadiness, calendarSessionInstant, calendarSessionZoneLabel, collapseCancelledCalendarSessions, groupCalendarOpenSessions, isAssignableCalendarSession, isMovableCalendarSession } from '../../../lib/instructorCalendar'
import { requestsForSession, type PendingRequest } from '../../../lib/instructorRequests'
import { formatTime12h, formatTimeRange12h } from '../../../lib/courseSchedule'
import { cn } from '../../../lib/cn'
import { MaterialIcon, Popup } from '../../ui'
import { OpenTimesList, type CalendarActions, type CalendarStatusProps } from './DaySchedule'
import { RequestChip } from './RequestChip'

const cellBadge = 'mt-1 inline-flex max-w-full items-center rounded-full px-2 py-0.5 text-[11px] font-semibold leading-4'

function WeekOpenTimes({ sessions, requests, onAssign, onMove, showZone }: {
  sessions: CalendarSession[]; requests: PendingRequest[]; showZone: boolean
} & Pick<CalendarActions, 'onAssign' | 'onMove'>) {
  const words = useStudentWords()
  const first = sessions[0], last = sessions.at(-1)!
  const open = sessions.filter(s => isAssignableCalendarSession(s)).reduce((n, s) => n + (s.remaining ?? 0), 0)
  const asked = new Set(sessions.flatMap(s => requestsForSession(s, requests).map(r => r.id))).size
  return <Popup title={first.courseName} description={`${calendarDateLabel(first.date, { weekday: 'long', month: 'short', day: 'numeric' })} · ${formatTimeRange12h(first.start, last.end)}`}
    trigger={show => <button type="button" onClick={show} className="flex min-h-16 w-full flex-col justify-center rounded-lg bg-slate-50 px-2 py-1.5 text-left hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-800">
      <span className="text-[11px] leading-4 text-slate-600">{formatTimeRange12h(first.start, last.end)}{showZone && ` ${calendarSessionZoneLabel(first)}`}</span>
      <strong className="break-words text-xs leading-4 text-sky-800">{first.courseName}</strong>
      <span className="mt-1 text-[11px] font-semibold leading-4 text-sky-800">{sessions.length} times · {open ? `${open} open` : `No ${words.many}`}</span>
      {asked > 0 && <span className={cn(cellBadge, 'bg-amber-50 text-amber-800')}>{asked} {asked === 1 ? 'request' : 'requests'}</span>}
    </button>}>
    {close => <OpenTimesList sessions={sessions} requests={requests} onAssign={s => { close(); onAssign(s) }} onMove={s => { close(); onMove(s) }}/>}
  </Popup>
}

export function WeeklyCalendar({ sessions, date, onDate, onOpen, onAssign, onMove, onChangeDay, status, agendas, availableOnly }: {
  sessions: CalendarSession[]; date: string; onDate: (date: string) => void
  status: CalendarStatusProps; agendas: Map<string, InstructorAgenda>; availableOnly: boolean
  /** `to` is where the Session was dropped. Nothing is saved until the review is confirmed. */
  onMove: (session: CalendarSession, to?: { date: string; start: string }) => void
} & Pick<CalendarActions, 'onOpen' | 'onAssign' | 'onChangeDay'>) {
  const words = useStudentWords()
  const range = calendarRange('week', date), dates = calendarDates(range.start, range.end)
  const zones = [...new Set(sessions.map(s => s.timezone))], places = new Set(sessions.map(s => s.locationId ?? s.location))
  const rows = collapseCancelledCalendarSessions(sessions)
  const [dragged, setDragged] = useState<CalendarSession | null>(null)
  const [over, setOver] = useState(''), [now] = useState(() => Date.now())
  if (!sessions.length) return <CalendarEmpty week />
  // A drop on a day keeps the time. A drop on an empty time in the same Course takes that time.
  const dayTarget = (d: string) => dragged && d !== dragged.date && zonedWallTimeToUtc(d, dragged.start, dragged.timezone).getTime() > now ? { date: d, start: dragged.start } : null
  const slotTarget = (s: CalendarSession) => dragged && s.id !== dragged.id && s.courseId === dragged.courseId && !s.childIds.length && !s.held && isMovableCalendarSession(s) ? { date: s.date, start: s.start } : null
  const dropOn = (key: string, to: { date: string; start: string } | null) => to && dragged ? {
    onDragOver: (event: React.DragEvent) => { event.preventDefault(); event.stopPropagation(); event.dataTransfer.dropEffect = 'move'; if (over !== key) setOver(key) },
    onDrop: (event: React.DragEvent) => { event.preventDefault(); event.stopPropagation(); setDragged(null); setOver(''); onMove(dragged, to) },
  } : {}
  return <section className="hidden overflow-x-auto overscroll-x-contain md:block" aria-label="Weekly calendar">
    <div className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-100 py-2 text-xs text-slate-500">
      <span>{zones.length === 1 ? `Times in ${timeZoneLabel(zones[0])}` : 'Location times · time zone shown per Session'}</span>
      <span>{availableOnly ? 'Open places' : 'Drag a Session to another day, or use Move'}</span>
    </div>
    <div className="grid min-w-[56rem] grid-cols-7 divide-x divide-slate-100">
      {dates.map(d => {
        const daily = rows.filter(s => s.date === d).sort((a, b) => calendarSessionInstant(a) - calendarSessionInstant(b) || a.courseName.localeCompare(b.courseName))
        const remaining = daily.filter(s => isAssignableCalendarSession(s)).reduce((n, s) => n + (s.remaining ?? 0), 0)
        const target = dayTarget(d)
        return <div key={d} {...dropOn(d, target)} data-day={d} className={cn('min-w-0 transition-opacity', d === date && 'bg-sky-50/30', dragged && !target && d !== dragged.date && 'opacity-50', over === d && target && 'bg-sky-100')}>
          <button type="button" aria-pressed={d === date} onClick={() => onDate(d)}
            aria-label={`${calendarDateLabel(d, { weekday: 'long', month: 'short', day: 'numeric' })}, ${remaining} open places`}
            className={cn('flex min-h-16 w-full flex-col items-center justify-center gap-0.5 border-b border-slate-100 py-2 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-800', d === date ? 'bg-sky-50 text-sky-800' : 'text-slate-600 hover:bg-slate-50')}>
            <span className="flex items-center gap-1"><span>{calendarDateLabel(d, { weekday: 'short' })}</span><strong className={cn('grid size-7 place-items-center rounded-lg text-sm', d === date && 'bg-primary text-white')}>{Number(d.slice(8))}</strong></span>
            <span className={cn('text-[11px]', target || remaining ? 'font-semibold text-sky-800' : 'text-slate-500')}>{target ? `Move to ${formatTime12h(target.start)}` : remaining ? `${remaining} open` : '—'}</span>
          </button>
          <div className="space-y-1.5 p-1.5">
            {!daily.length && <p className="py-3 text-center text-[11px] text-slate-500">No Sessions</p>}
            {groupCalendarOpenSessions(daily).sort((a, b) => calendarSessionInstant(a[0]) - calendarSessionInstant(b[0])).map(group => {
              if (group.length > 1) return <WeekOpenTimes key={group[0].id} sessions={group} requests={status.requests} showZone={zones.length > 1} onAssign={onAssign} onMove={onMove}/>
              const s = group[0], vacant = isAssignableCalendarSession(s), empty = !s.childIds.length, movable = isMovableCalendarSession(s)
              const full = !s.cancelled && s.capacity != null && s.childIds.length >= s.capacity
              const readiness = calendarSessionReadiness(s, agendas.get(s.date) ?? null)
              const flagged = readiness.flagged.length, missing = readiness.missingBuds.length, forms = readiness.missingForms.length
              const failed = s.date === date && !status.remindersLoading && !status.reminderError
                ? status.reminders.filter(r => r.courseId === s.courseId && s.childIds.includes(r.childId)).reduce((n, r) => n + r.failed, 0) : 0
              const label = `${s.courseName}, ${calendarDateLabel(s.date, { weekday: 'long', month: 'short', day: 'numeric' })}, ${formatTimeRange12h(s.start, s.end)} ${calendarSessionZoneLabel(s)}, ${s.location}, ${calendarOccupancyLabel(s)}${vacant && s.remaining ? `, ${s.remaining} open places` : ''}${s.cancelled ? ', cancelled' : s.moved ? ', moved' : ''}`
              const issues = [flagged && `${flagged} to review`, missing && `${missing} ${missing === 1 ? 'check-in' : 'check-ins'} missing`, forms && `${forms} ${forms === 1 ? 'form' : 'forms'} missing`].filter(Boolean)
              const slot = slotTarget(s), book = empty && vacant
              return <article key={s.id} aria-label={label} title={label} {...dropOn(s.id, slot)} draggable={movable || undefined}
                onDragStart={event => {
                  event.dataTransfer.effectAllowed = 'move'
                  event.dataTransfer.setData('text/plain', label)
                  // Chrome cancels a drag when the page changes inside this event.
                  setTimeout(() => setDragged(s))
                }}
                onDragEnd={() => { setDragged(null); setOver('') }}
                className={cn('min-w-0 overflow-hidden rounded-lg bg-slate-50', movable && 'cursor-grab', s.cancelled && 'opacity-70', dragged?.id === s.id && 'opacity-50', slot && 'bg-sky-50', over === s.id && slot && 'bg-sky-200')}>
                <button type="button" onClick={() => s.cancelled ? onChangeDay(s) : book ? onAssign(s) : onOpen(s)} aria-label={`${s.cancelled ? 'Edit or restore' : book ? `Book ${words.one}` : 'Open roster'} · ${label}`}
                  className="min-h-16 w-full min-w-0 px-2 py-1.5 text-left hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-800">
                  <span className="block text-[11px] leading-4 text-slate-600">{formatTime12h(s.start)}{zones.length > 1 && ` ${calendarSessionZoneLabel(s)}`}{!s.cancelled && s.changed && (s.moved ? ' · Moved' : ' · Changed')}</span>
                  <strong className="line-clamp-2 block break-words text-xs leading-4 text-sky-800">{s.courseName}</strong>
                  {places.size > 1 && <span className="block truncate text-[11px] leading-4 text-slate-600">{s.location}</span>}
                  <span className={cn(cellBadge, s.cancelled || full ? 'bg-slate-200 text-slate-700' : empty ? 'bg-white text-slate-700' : 'bg-sky-50 text-sky-800')}>{s.cancelled ? 'Cancelled' : empty && s.remaining ? `${s.remaining} open` : calendarOccupancyLabel(s)}</span>
                  {s.held > 0 && !s.cancelled && <span className={cn(cellBadge, 'bg-amber-50 text-amber-800')}>{s.held} held for waitlist</span>}
                  {!s.cancelled && issues.map(issue => <span key={String(issue)} className={cn(cellBadge, issue === issues[0] && flagged ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800')}>{issue}</span>)}
                  {!s.cancelled && failed > 0 && <span className="mt-1 block text-[11px] font-semibold leading-4 text-red-800">{failed} {failed === 1 ? 'reminder' : 'reminders'} not delivered</span>}
                </button>
                <RequestChip session={s} requests={status.requests} className="w-full px-2 text-[11px]"/>
                {movable && <div className="flex flex-wrap">
                  {vacant && !empty && <ActionButton variant="ghost" size="sm" onClick={() => onAssign(s)} aria-label={`Book ${words.one} · ${label}`} className="flex-1 whitespace-nowrap px-1 text-xs">Book{s.remaining ? ` · ${s.remaining}` : ''}</ActionButton>}
                  <ActionButton variant="ghost" size="sm" className="flex-1 px-1 text-xs" aria-label={`Move Session · ${label}`} onClick={() => onMove(s)} leadingIcon={vacant && !empty ? undefined : <MaterialIcon name="drag_indicator" size={16}/>}>Move</ActionButton>
                </div>}
              </article>
            })}
          </div>
        </div>
      })}
    </div>

  </section>
}

export function MonthlyCalendar({ date, sessions, requests, onDate }: { date: string; sessions: CalendarSession[]; requests: PendingRequest[]; onDate: (date: string) => void }) {
  const range = calendarRange('month', date), dates = calendarDates(range.start, range.end)
  return <section className="overflow-x-auto py-2 lg:pr-8" aria-label="Month calendar">
    <div className="grid grid-cols-7 gap-0.5 sm:gap-2">{dates.slice(0, 7).map(d => <span key={d} className="py-1 text-center text-[11px] font-semibold uppercase text-slate-500">{calendarDateLabel(d, { weekday: 'narrow' })}</span>)}</div>
    <div className="grid grid-cols-7 gap-0.5 sm:gap-2">{dates.map(d => {
      const scheduled = sessions.filter(s => s.date === d && !s.cancelled && s.childIds.length > 0)
      const remaining = sessions.filter(s => s.date === d && isAssignableCalendarSession(s)).reduce((n, s) => n + (s.remaining ?? 0), 0)
      const asked = new Set(sessions.filter(s => s.date === d).flatMap(s => requestsForSession(s, requests).map(r => r.id))).size
      const cancelled = sessions.some(s => s.date === d && s.cancelled)
      const adjacent = d.slice(0, 7) !== date.slice(0, 7)
      return <button type="button" key={d} aria-pressed={date === d} onClick={() => onDate(d)} aria-label={`${calendarDateLabel(d, { weekday: 'long', month: 'long', day: 'numeric' })}, ${scheduled.length} booked Sessions, ${remaining} open places${asked ? `, ${asked} ${asked === 1 ? 'request' : 'requests'}` : ''}${cancelled ? ', cancellation' : ''}`}
        className={cn('flex min-h-20 !min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-xs transition-colors', adjacent ? 'bg-slate-50 text-slate-400' : 'bg-sky-50 text-slate-800', date === d && 'bg-primary text-white', !date || 'hover:shadow-sm')}>
        <strong className="text-sm">{Number(d.slice(8))}</strong>
        {scheduled.length > 0 && <span className={cn('text-[11px] font-semibold leading-4', date === d ? 'text-white' : 'text-slate-800')}>{scheduled.length}<span className="hidden sm:inline"> booked</span></span>}
        {remaining > 0 ? <span className={cn('text-[11px] font-semibold leading-4', date === d ? 'text-sky-100' : 'text-sky-800')}>{remaining} open</span> : scheduled.length > 0 ? null : <span className={cn('text-[11px] leading-4', date === d ? 'text-white/60' : 'text-slate-400')}>—</span>}
        {asked > 0 && <span className={cn('inline-flex items-center text-[11px] font-semibold leading-3', date === d ? 'text-white' : 'text-amber-800')}><MaterialIcon name="mark_email_unread" size={13} className="mr-0.5"/>{asked}</span>}
        {cancelled && <span className="text-[11px] leading-3"><span className="sm:hidden" aria-label="Cancelled">×</span><span className="hidden sm:inline">Cancelled</span></span>}
      </button>
    })}</div>
  </section>
}

export function CalendarViewPicker({ view, onChange }: { view: InstructorCalendarView; onChange: (view: InstructorCalendarView) => void }) {
  return <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="Calendar view">{(['day', 'week', 'month'] as const).map(v => <button type="button" key={v} aria-pressed={v === view} onClick={() => onChange(v)} className={cn('min-h-11 rounded-lg px-2 text-sm sm:px-3 font-semibold transition-colors', v === view ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:bg-white/70')}>{v[0].toUpperCase() + v.slice(1)}</button>)}</div>
}
