import { useStudentWords } from '../../../contexts/useStudentWords'
import { FamilyLink } from '../FamilyLink'
import { timeZoneLabel } from '../../../lib/timeZone/calendar'
import { CalendarEmpty } from './CalendarEmpty'
import { LoadingSkeleton } from '../../ui/LoadingSkeleton'
import { useId } from 'react'
import type { InstructorAgenda } from '../../../lib/api/agenda'
import type { InstructorReminderStatus } from '../../../lib/api/instructorCalendar'
import { calendarDateLabel, calendarDates, calendarRange, calendarOccupancyLabel, calendarSessionReadiness, calendarSessionInstant, calendarSessionZoneLabel, collapseCancelledCalendarSessions, groupCalendarOpenSessions, isAssignableCalendarSession, isMovableCalendarSession, type CalendarSession } from '../../../lib/instructorCalendar'
import { shiftForSession, type AgendaShiftId } from '../../../lib/instructorAgendaLayout'
import { formatTime12h, formatTimeRange12h } from '../../../lib/courseSchedule'
import { cn } from '../../../lib/cn'
import { ActionButton as Button } from '../../ui/ActionButton'
import { AlertMessage, Badge, MaterialIcon, Popup, ProfileAvatar } from '../../ui'
import type { PendingRequest } from '../../../lib/instructorRequests'
import type { SessionCompletion } from '../../../lib/api/sessionCompletion'
import { SessionComplete } from '../SessionComplete'
import { sessionDateLabel } from '../../../lib/scheduleText'
import { RequestChip } from './RequestChip'

export interface CalendarStatusProps {
  agenda: InstructorAgenda | null
  checking: boolean
  agendaError: string | null
  reminders: InstructorReminderStatus[]
  remindersLoading: boolean
  reminderError: string | null
  onRetry: () => void
  onRetryAgenda: () => void
  requests: PendingRequest[]
  /** Completion records by Session id. Null while they load or when they are unavailable. */
  completions: Map<string, SessionCompletion> | null
  onCompletion: (completion: SessionCompletion) => void
}
export interface CalendarActions {
  onOpen: (session: CalendarSession) => void
  /** Book student into this Session. */
  onAssign: (session: CalendarSession) => void
  onReview: (submissionId: string, session: CalendarSession) => void
  /** Move this Session for everyone in it. */
  onMove: (session: CalendarSession) => void
  onMoveStudent: (childId: string, session: CalendarSession) => void
  /** Restore or edit a cancelled day. */
  onChangeDay: (session: CalendarSession) => void
}

export function CalendarDayStrip({ date, sessions, loading = false, onDate }: {
  date: string; sessions: CalendarSession[]; loading?: boolean; onDate: (date: string) => void
}) {
  const range = calendarRange('week', date)
  return <nav className="overflow-x-auto py-3" aria-label="Select calendar date">
    <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
    {calendarDates(range.start, range.end).map(day => {
      const open = sessions.filter(s => s.date === day && isAssignableCalendarSession(s)).reduce((total, s) => total + (s.remaining ?? 0), 0)
      const active = day === date
      return <button type="button" key={day} onClick={() => onDate(day)} aria-pressed={active}
        aria-label={`${calendarDateLabel(day, { weekday: 'long', month: 'short', day: 'numeric' })}, ${loading ? 'availability pending' : `${open} open places`}`}
        className={cn('flex min-h-16 !min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-xs transition-colors', active ? 'bg-primary text-white shadow-sm' : 'bg-slate-50 text-slate-600 hover:bg-slate-100')}>
        <span className="flex flex-col items-center justify-center sm:flex-row sm:gap-1"><span className="text-[11px] sm:text-xs">{calendarDateLabel(day, { weekday: 'short' })}</span><strong className="text-base">{Number(day.slice(8))}</strong></span>
        <span className={cn('text-center text-[11px] font-semibold leading-4 max-[359px]:w-7 min-[360px]:max-sm:px-1 sm:text-xs', !active && (open ? 'text-sky-800' : 'text-slate-500'))}>{!loading && open ? `${open} open` : '—'}</span>
      </button>
    })}
    </div>
  </nav>
}

export function CalendarPrimaryAction({ sessions, agenda, checking, agendaError, actions }: {
  sessions: CalendarSession[]; actions: CalendarActions
} & Pick<CalendarStatusProps, 'agenda' | 'checking' | 'agendaError'>) {
  const entries = sessions.filter(s => !s.cancelled && s.childIds.length).map(session => ({ session, readiness: calendarSessionReadiness(session, agenda) }))
  if (checking || agendaError || !entries.every(entry => entry.readiness.known)) return null
  const firstFlagged = entries.find(entry => entry.readiness.flagged.length > 0)
  const primary = firstFlagged
  if (!primary) return null
  const flagged = entries.reduce((count, entry) => count + entry.readiness.flagged.length, 0)
  return <Button onClick={() => {
    const student = firstFlagged?.readiness.flagged[0]
    if (student?.budsSubmissionId) actions.onReview(student.budsSubmissionId, primary.session)
    else actions.onOpen(primary.session)
  }} className="text-xs">{`Review check-ins (${flagged})`}</Button>
}

export function CalendarStatusBar({ sessions, agenda, checking, agendaError, reminders, remindersLoading, reminderError, onRetry, onRetryAgenda }: {
  sessions: CalendarSession[]
} & Omit<CalendarStatusProps, 'requests' | 'completions' | 'onCompletion'>) {
  const words = useStudentWords()
  const entries = sessions.filter(s => !s.cancelled && s.childIds.length).map(session => ({ session, readiness: calendarSessionReadiness(session, agenda) }))
  const states = entries.map(entry => entry.readiness)
  const known = !checking && !agendaError && states.every(s => s.known)
  const missing = states.reduce((total, s) => total + s.missingBuds.length, 0)
  const flagged = states.reduce((total, s) => total + s.flagged.length, 0)
  const cleared = states.reduce((total, state) => total + (state.due ? state.students.filter(student => student.budsRequired && !student.budsMissing && !student.hasHealthAlert).length : 0), 0)
  const budsRequired = states.reduce((total, state) => total + (state.due ? state.students.filter(student => student.budsRequired).length : 0), 0)
  const forms = states.reduce((total, s) => total + s.missingForms.length, 0)
  const failed = reminders.reduce((total, r) => total + r.failed, 0)
  const sent = reminders.reduce((total, r) => total + r.sent, 0)
  const pending = reminders.reduce((total, r) => total + r.pending, 0)
  return <div className="flex flex-wrap items-center gap-x-2 gap-y-1 py-2 text-[11px]" aria-label="Selected day readiness and reminders">
    <strong className="inline-flex items-center gap-1 text-slate-600"><MaterialIcon name="fact_check" size={16}/>Check-ins</strong>
    {checking ? <LoadingSkeleton label="Checking check-in status"><div className="h-5 w-20 rounded-lg bg-aqua-mist" /></LoadingSkeleton>
      : !known ? <span className="text-slate-500">Status unavailable</span> : <>
      {budsRequired > 0 && <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700"><MaterialIcon name="check_circle" size={13}/>{cleared} cleared</span>}
      {flagged > 0 && <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-red-50 px-2 py-0.5 font-semibold text-red-700"><MaterialIcon name="priority_high" size={13}/>{flagged} to review</span>}
      {missing > 0 && <span className="whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">{missing} missing</span>}
      {forms > 0 && <span className="whitespace-nowrap rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">{forms} {forms === 1 ? 'form' : 'forms'} missing</span>}
      {!entries.length ? <span className="text-slate-500">No assigned {words.many}</span> : !flagged && !missing && !forms ? <span className="text-slate-600">{states.some(s => !s.due) ? 'Due on Session day' : budsRequired ? 'Checks up to date' : 'No daily check-in assigned'}</span> : null}
    </>}
    <span className="hidden h-3 border-l border-slate-200 sm:block" aria-hidden="true"/>
    <span className="inline-flex items-center gap-1 text-slate-500"><MaterialIcon name="notifications_none" size={15}/>{!remindersLoading && !reminderError && !failed && !pending && !sent ? 'No reminders sent' : 'Reminders'}</span>
    {remindersLoading ? <LoadingSkeleton label="Loading reminder status"><div className="h-5 w-16 rounded-lg bg-aqua-mist" /></LoadingSkeleton> : reminderError ? <button type="button" className="min-h-11 font-semibold text-sky-800 underline" onClick={onRetry}>Unavailable · Retry</button> : <>
      {failed > 0 && <span className="rounded bg-red-50 px-1.5 py-0.5 font-semibold text-red-800">{failed} not delivered</span>}
      {pending > 0 && <span className="text-slate-600">{pending} pending</span>}
      {sent > 0 && <span className="text-slate-600">{sent} sent</span>}
    </>}
    {!checking && agendaError ? <div className="flex w-full flex-wrap items-center gap-2"><AlertMessage>{agendaError}</AlertMessage><Button variant="secondary" onClick={onRetryAgenda}>Retry check-in status</Button></div> : !checking && !known && <Button variant="secondary" onClick={onRetryAgenda}>Refresh readiness</Button>}
  </div>
}

const SHIFTS: Array<{ id: AgendaShiftId; title: string; icon: string }> = [
  { id: 'morning', title: 'Morning', icon: 'wb_sunny' },
  { id: 'afternoon', title: 'Afternoon', icon: 'wb_twilight' },
  { id: 'evening', title: 'Evening', icon: 'nights_stay' },
]

type AgendaStudent = ReturnType<typeof calendarSessionReadiness>['students'][number]

function SessionRow({ session: s, status, onOpen, onAssign, onReview, onMove, onMoveStudent, onChangeDay, showZone }: {
  session: CalendarSession; status: CalendarStatusProps; showZone: boolean
} & CalendarActions) {
  const words = useStudentWords()
  const ready = calendarSessionReadiness(s, status.agenda)
  const known = ready.known && !status.checking && !status.agendaError
  const assignable = isAssignableCalendarSession(s), movable = isMovableCalendarSession(s)
  const full = !s.cancelled && s.capacity != null && s.childIds.length >= s.capacity
  const details = new Map(known ? ready.students.map(student => [student.childId, student]) : [])
  const students = [...s.source.students].sort((a, b) => Number(details.get(b.id)?.hasHealthAlert ?? 0) - Number(details.get(a.id)?.hasHealthAlert ?? 0))
  const zone = showZone ? calendarSessionZoneLabel(s) : null
  const remindersKnown = !status.remindersLoading && !status.reminderError
  const failed = remindersKnown ? status.reminders.filter(r => r.courseId === s.courseId && s.childIds.includes(r.childId) && r.date === s.date).reduce((n, r) => n + r.failed, 0) : 0
  const time = `${s.courseName}, ${formatTimeRange12h(s.start, s.end)}`
  function checkIn(student: AgendaStudent) {
    return !ready.due ? null : !student.budsRequired ? { label: 'No check-in', tone: 'neutral' as const }
      : student.hasHealthAlert ? { label: 'Needs review', tone: 'danger' as const }
        : student.budsMissing ? { label: 'Check-in missing', tone: 'warning' as const } : { label: 'Check-in received', tone: 'success' as const }
  }
  function studentRow(student: (typeof students)[number], close?: () => void) {
    const detail = details.get(student.id), badge = detail && checkIn(detail), submissionId = detail?.budsSubmissionId
    const reminder = remindersKnown ? status.reminders.find(r => r.courseId === s.courseId && r.childId === student.id && r.date === s.date) : undefined
    const facts = [student.one_time && 'One Session', detail?.waiverMissing && 'Form missing', reminder && (reminder.failed > 0 ? 'Reminder not delivered' : reminder.pending > 0 ? 'Reminder pending' : reminder.sent > 0 ? 'Reminder sent' : '')].filter(Boolean)
    const go = (action: () => void) => { close?.(); action() }
    return <div key={student.id} className="flex min-w-0 flex-wrap items-center justify-between gap-x-2">
      <div className="flex min-h-11 min-w-0 flex-1 basis-40 items-center gap-2"><ProfileAvatar firstName={student.first_name} lastName={student.last_name} size="xs"/><div className="min-w-0"><p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-semibold text-slate-900">{student.first_name} {student.last_name}{detail?.hasMedicalFlag && <span role="img" aria-label="Medical note on file" title="Medical note on file"><MaterialIcon name="health_and_safety" size={16} className="text-amber-800"/></span>}{badge && <Badge tone={badge.tone}>{badge.label}</Badge>}</p>
        {facts.length > 0 && <p className="text-xs text-slate-600">{facts.join(' · ')}</p>}
      </div></div>
      <div className="flex flex-wrap items-center gap-x-2 empty:hidden">{student.parent_id && <FamilyLink parentId={student.parent_id} name={student.parent_name || 'Family'} className="text-xs" />}{submissionId && <Button size="sm" variant="ghost" className="px-2 text-xs" onClick={() => go(() => onReview(submissionId, s))}>Review check-in</Button>}{movable && <Button size="sm" variant="ghost" className="px-2 text-xs" aria-label={`Move ${student.first_name} from ${time}`} onClick={() => go(() => onMoveStudent(student.id, s))}>Move {words.one}</Button>}</div>
    </div>
  }
  return <article aria-label={`${time}${s.cancelled ? ', cancelled' : ''}`}
    className={cn('grid grid-cols-[4rem_minmax(0,1fr)] gap-x-3 py-4 sm:grid-cols-[5rem_minmax(0,1fr)]', s.cancelled && 'opacity-75')}>
    <div>
      <p className="whitespace-nowrap text-xs font-bold text-slate-900">{formatTime12h(s.start)}</p>
      <p className="whitespace-nowrap text-xs text-slate-500">{formatTime12h(s.end)}</p>
      {zone && <p title={s.timezone} className="text-xs text-slate-500">{zone}</p>}
    </div>
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="w-full min-w-0 sm:w-auto sm:flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="min-w-0 break-words text-sm font-bold text-slate-900">{s.courseName}</h3>{s.cancelled ? <Badge>Cancelled</Badge> : <Badge tone={full || !s.childIds.length ? 'neutral' : 'success'}>{calendarOccupancyLabel(s)}</Badge>}{!s.cancelled && s.changed && <Badge>{s.moved ? 'Moved' : 'Time changed'}</Badge>}</div><p className="break-words text-xs text-slate-600">{s.location}{s.locationDetail ? ` · ${s.locationDetail}` : ''}</p>
          {s.moved && <p className="text-xs text-slate-600">Usually {sessionDateLabel(s.baseDate)} · {formatTime12h(s.baseStart)}</p>}</div>
        <div className="flex w-full flex-wrap items-center gap-1.5 pt-2 sm:w-auto sm:shrink-0 sm:justify-end sm:pt-0">
          {s.cancelled ? <Button size="sm" variant="ghost" onClick={() => onChangeDay(s)} className="px-3 text-sm">Edit or restore</Button> : <>
            {assignable && <Button size="sm" variant="secondary" onClick={() => onAssign(s)} aria-label={`Book ${words.one} into ${time}${s.remaining == null ? '' : `, ${s.remaining} open places`}`} className="flex-auto whitespace-nowrap px-2 text-sm sm:flex-none sm:px-3">{s.remaining == null ? 'Book' : `Book · ${s.remaining} open`}</Button>}
            {movable && <Button size="sm" variant="secondary" onClick={() => onMove(s)} aria-label={`Move Session: ${time}`} className="flex-auto whitespace-nowrap px-2 text-sm sm:flex-none sm:px-3">Move</Button>}
            {s.childIds.length > 0 && <Button size="sm" onClick={() => onOpen(s)} aria-label={`Open roster for ${time}`} className="flex-auto whitespace-nowrap px-2 text-sm sm:flex-none sm:px-3">Roster</Button>}
          </>}
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1 text-xs empty:hidden">
        {!s.cancelled && <>
          <RequestChip session={s} requests={status.requests} className="-ml-2"/>
          {s.held > 0 && <Badge tone="warning">{s.held} held for waitlist</Badge>}
          {known && ready.flagged.length > 0 && <Badge tone="danger"><MaterialIcon name="priority_high" size={14}/>{ready.flagged.length} to review</Badge>}
          {known && ready.missingBuds.length > 0 && <Badge tone="warning">{ready.missingBuds.length} {ready.missingBuds.length === 1 ? 'check-in' : 'check-ins'} missing</Badge>}
          {known && ready.missingForms.length > 0 && <Badge tone="warning">{ready.missingForms.length} {ready.missingForms.length === 1 ? 'form' : 'forms'} missing</Badge>}
          {failed > 0 && <Badge tone="danger">{failed} {failed === 1 ? 'reminder' : 'reminders'} not delivered</Badge>}
          {s.childIds.length > 0 && !known && <span className="text-slate-500">{status.checking ? 'Checking check-ins…' : 'Check-in status unavailable'}</span>}
        </>}
      </div>
      {!s.cancelled && students.length > 0 && <div className="mt-1">
        {students.slice(0, 3).map(student => studentRow(student))}
        {students.length > 3 && <Popup title={`${students.length} ${words.many}`} description={time}
          trigger={show => <Button size="sm" variant="secondary" onClick={show} className="mt-1 px-3 text-sm">View all {students.length} {words.many}</Button>}>
          {close => <div className="divide-y divide-slate-100">{students.map(student => studentRow(student, close))}</div>}
        </Popup>}
      </div>}
      {s.note && <p className="mt-0.5 break-words text-xs text-slate-600">{s.note}</p>}
      {s.childIds.length > 0 && status.completions && <div className="mt-2 empty:hidden"><SessionComplete compact session={s.source} completion={status.completions.get(s.id)} onChange={status.onCompletion}/></div>}
    </div>
  </article>
}

function OpenTimesRow({ sessions, requests, onAssign, onMove, showZone }: {
  sessions: CalendarSession[]; requests: PendingRequest[]; showZone: boolean
} & Pick<CalendarActions, 'onAssign' | 'onMove'>) {
  const words = useStudentWords()
  const first = sessions[0], last = sessions.at(-1)!
  const open = sessions.filter(s => isAssignableCalendarSession(s)).reduce((n, s) => n + (s.remaining ?? 0), 0)
  const zone = showZone ? calendarSessionZoneLabel(first) : null
  return <article aria-label={`${first.courseName}, ${sessions.length} empty times, ${formatTimeRange12h(first.start, last.end)}`} className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-3 py-4 sm:grid-cols-[5rem_minmax(0,1fr)]">
    <div><p className="whitespace-nowrap text-xs font-bold text-slate-900">{formatTime12h(first.start)}</p><p className="whitespace-nowrap text-xs text-slate-500">{formatTime12h(last.end)}</p>{zone && <p title={first.timezone} className="text-xs text-slate-500">{zone}</p>}</div>
    <div className="min-w-0">
      <h3 className="text-sm font-semibold text-slate-900">{first.courseName}</h3><p className="text-xs text-slate-600">{first.location}{first.locationDetail ? ` · ${first.locationDetail}` : ''}{first.changed && ' · Time changed'}</p>
      <Popup title={first.courseName} description={`${calendarDateLabel(first.date, { weekday: 'long', month: 'short', day: 'numeric' })} · ${formatTimeRange12h(first.start, last.end)}`}
        trigger={show => <div className="flex flex-wrap items-center justify-between gap-2 pt-2"><span className="text-sm text-slate-700">{sessions.length} times{open ? ` · ${open} open places` : ` · No ${words.many}`}</span><Button size="sm" variant="secondary" onClick={show} className="px-3 text-sm">View times</Button></div>}>
        {close => <OpenTimesList sessions={sessions} requests={requests} onAssign={s => { close(); onAssign(s) }} onMove={s => { close(); onMove(s) }}/>}
      </Popup>
      {first.note && <p className="text-xs text-slate-600">{first.note}</p>}
    </div>
  </article>
}

/** Each empty time keeps its own Session, with the same Book and Move actions as a booked one. */
export function OpenTimesList({ sessions, requests, onAssign, onMove }: { sessions: CalendarSession[]; requests: PendingRequest[] } & Pick<CalendarActions, 'onAssign' | 'onMove'>) {
  const words = useStudentWords()
  return <ul className="divide-y divide-slate-100">{sessions.map(s => <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm first:pt-0 last:pb-0">
    <span className="whitespace-nowrap font-semibold">{formatTimeRange12h(s.start, s.end)}</span>
    <span className="flex flex-wrap items-center gap-1"><RequestChip session={s} requests={requests}/>
      {isAssignableCalendarSession(s) ? <Button size="sm" variant="secondary" onClick={() => onAssign(s)} aria-label={`Book ${words.one} into ${s.courseName}, ${formatTimeRange12h(s.start, s.end)}`} className="px-3 text-sm">Book{s.remaining == null ? '' : ` · ${s.remaining} open`}</Button> : <span className="text-slate-600">{s.held ? 'Held for waitlist' : isMovableCalendarSession(s) ? 'No open places' : 'Past'}</span>}
      {isMovableCalendarSession(s) && <Button size="sm" variant="ghost" onClick={() => onMove(s)} aria-label={`Move Session: ${s.courseName}, ${formatTimeRange12h(s.start, s.end)}`} className="px-3 text-sm">Move</Button>}
    </span>
  </li>)}</ul>
}

export function DaySchedule({ date, sessions, status, showSummary = true, showHeading = true, stagger = false, ...actions }: {
  date: string; sessions: CalendarSession[]; status: CalendarStatusProps; showSummary?: boolean; showHeading?: boolean; stagger?: boolean
} & CalendarActions) {
  const words = useStudentWords()
  const headingId = useId()
  const zones = [...new Set(sessions.map(s => s.timezone))].sort()
  const rows = collapseCancelledCalendarSessions(sessions)
  return <section aria-labelledby={showHeading ? headingId : undefined} aria-label={showHeading ? undefined : 'Daily Sessions'}>
    {showHeading && <div className="flex flex-wrap items-center justify-between gap-1 py-2">
      <h2 id={headingId} className="text-sm font-semibold text-slate-900">{calendarDateLabel(date, { weekday: 'long', month: 'short', day: 'numeric' })}</h2>
      <span className="text-[11px] text-slate-500">{sessions.filter(s => s.childIds.length > 0 && !s.cancelled).length} with {words.many}</span>
    </div>}
    {showSummary && <CalendarStatusBar sessions={sessions} {...status}/>}
    {!sessions.length ? <CalendarEmpty /> : <>
      <p className="py-1 text-xs text-slate-500">{zones.length === 1 ? `Times in ${timeZoneLabel(zones[0])}` : 'Location times · time zone shown beside each Session'}</p>
      {SHIFTS.map(shift => {
        const groups = groupCalendarOpenSessions(rows.filter(s => shiftForSession({ startTime: s.start }) === shift.id)).sort((a, b) => calendarSessionInstant(a[0]) - calendarSessionInstant(b[0]) || a[0].courseName.localeCompare(b[0].courseName))
        const count = groups.reduce((n, group) => n + group.length, 0)
        if (!groups.length) return null
        return <section key={shift.id} className={stagger ? 'stagger' : undefined} aria-label={`${shift.title} schedule`}>
          <header className="flex items-center justify-between gap-2 pt-5"><h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-800"><MaterialIcon name={shift.icon} size={19} className="text-slate-500"/>{shift.title}</h3><span className="text-xs font-semibold text-slate-500">{count} {count === 1 ? 'Session' : 'Sessions'}</span></header>
          <div className="divide-y divide-slate-200">{groups.map(group => group.length > 1 ? <OpenTimesRow key={group[0].id} sessions={group} requests={status.requests} showZone={zones.length > 1} onAssign={actions.onAssign} onMove={actions.onMove}/> : <SessionRow key={group[0].id} session={group[0]} showZone={zones.length > 1} status={status} {...actions}/>)}</div>
        </section>
      })}
    </>}
  </section>
}
