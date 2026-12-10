import { useId } from 'react'
import type { InstructorAgenda } from '../../../lib/api/agenda'
import type { InstructorReminderStatus } from '../../../lib/api/instructorCalendar'
import { calendarDateLabel, calendarDates, calendarRange, calendarSessionReadiness, calendarSessionInstant, calendarSessionZoneLabel, collapseCancelledCalendarSessions, groupCalendarOpenSessions, isAssignableCalendarSession, type CalendarSession } from '../../../lib/instructorCalendar'
import { shiftForSession, type AgendaShiftId } from '../../../lib/instructorAgendaLayout'
import { formatTime12h, formatTimeRange12h } from '../../../lib/courseSchedule'
import { cn } from '../../../lib/cn'
import { ActionButton as Button } from '../../ui/ActionButton'
import { AlertMessage, MaterialIcon, ProfileAvatar } from '../../ui'

export interface CalendarStatusProps {
  agenda: InstructorAgenda | null
  checking: boolean
  agendaError: string | null
  reminders: InstructorReminderStatus[]
  remindersLoading: boolean
  reminderError: string | null
  onRetry: () => void
}
export interface CalendarActions {
  onOpen: (session: CalendarSession) => void
  onAssign: (session: CalendarSession) => void
  onReview: (submissionId: string, session: CalendarSession) => void
}

export function CalendarDayStrip({ date, sessions, onDate, onNavigateWeek, onToday }: {
  date: string; sessions: CalendarSession[]; onDate: (date: string) => void
  onNavigateWeek?: (direction: -1 | 1) => void; onToday?: () => void
}) {
  const range = calendarRange('week', date)
  return <nav className="border-b border-slate-200 bg-white px-0 py-2 sm:px-3" aria-label="Select calendar date">
    {onNavigateWeek && <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-3">
      <p className="text-sm font-bold text-slate-900">{calendarDateLabel(date, { month: 'long', year: 'numeric' })}</p>
      <div className="flex items-center gap-1">
        <Button variant="secondary" className="size-11 shrink-0 p-0" aria-label="Previous week" onClick={() => onNavigateWeek(-1)}><MaterialIcon name="chevron_left" size={20}/></Button>
        {onToday && <Button variant="secondary" className="px-2" onClick={onToday}>Today</Button>}
        <Button variant="secondary" className="size-11 shrink-0 p-0" aria-label="Next week" onClick={() => onNavigateWeek(1)}><MaterialIcon name="chevron_right" size={20}/></Button>
      </div>
    </div>}
    <div className="grid grid-cols-7 sm:gap-1">
    {calendarDates(range.start, range.end).map(day => {
      const open = sessions.filter(s => s.date === day && isAssignableCalendarSession(s)).reduce((total, s) => total + (s.remaining ?? 0), 0)
      const active = day === date
      return <button type="button" key={day} onClick={() => onDate(day)} aria-pressed={active}
        aria-label={`${calendarDateLabel(day, { weekday: 'long', month: 'short', day: 'numeric' })}, ${open} open places`}
        className={cn('flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-xs transition-colors', active ? 'bg-primary text-white' : 'text-slate-600 hover:bg-slate-50')}>
        <span className="flex flex-wrap items-center justify-center gap-1"><span className="text-[10px] sm:text-xs">{calendarDateLabel(day, { weekday: 'short' })}</span><strong className="text-base">{Number(day.slice(8))}</strong></span>
        <span className={cn('text-[10px] font-semibold sm:text-xs', !active && (open ? 'text-teal-800' : 'text-slate-500'))}>{open ? `${open} open` : '—'}</span>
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
  }} className="text-xs">{`Review BUDS (${flagged})`}</Button>
}

export function CalendarStatusBar({ sessions, agenda, checking, agendaError, reminders, remindersLoading, reminderError, onRetry }: {
  sessions: CalendarSession[]
} & CalendarStatusProps) {
  const entries = sessions.filter(s => !s.cancelled && s.childIds.length).map(session => ({ session, readiness: calendarSessionReadiness(session, agenda) }))
  const states = entries.map(entry => entry.readiness)
  const known = !checking && !agendaError && states.every(s => s.known)
  const missing = states.reduce((total, s) => total + s.missingBuds.length, 0)
  const flagged = states.reduce((total, s) => total + s.flagged.length, 0)
  const forms = states.reduce((total, s) => total + s.missingForms.length, 0)
  const failed = reminders.reduce((total, r) => total + r.failed, 0)
  const sent = reminders.reduce((total, r) => total + r.sent, 0)
  const pending = reminders.reduce((total, r) => total + r.pending, 0)
  return <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-slate-100 bg-slate-50/60 px-3 py-2 text-[11px] sm:px-4" aria-label="Selected day readiness and reminders">
    <strong className="inline-flex items-center gap-1 text-slate-600"><MaterialIcon name="fact_check" size={16}/>BUDS</strong>
    {!known ? <span className="text-slate-500">{checking ? 'Checking…' : 'Status unavailable'}</span> : <>
      {flagged > 0 && <span className="rounded bg-red-50 px-1.5 py-0.5 font-semibold text-red-800">{flagged} to review</span>}
      {missing > 0 && <span className="rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-900">{missing} missing</span>}
      {forms > 0 && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-900">{forms} {forms === 1 ? 'form' : 'forms'} missing</span>}
      {!entries.length ? <span className="text-slate-500">No assigned students</span> : !flagged && !missing && !forms ? <span className="text-slate-600">{states.some(s => !s.due) ? 'Due on Session day' : 'Checks up to date'}</span> : null}
    </>}
    <span className="hidden h-3 border-l border-slate-200 sm:block" aria-hidden="true"/>
    <span className="inline-flex items-center gap-1 text-slate-500"><MaterialIcon name="notifications_none" size={15}/>{!remindersLoading && !reminderError && !failed && !pending && !sent ? 'No push attempts' : 'Reminders'}</span>
    {remindersLoading ? <span role="status" className="text-slate-500">Loading…</span> : reminderError ? <button type="button" className="min-h-11 font-semibold text-teal-800 underline" onClick={onRetry}>Unavailable · Retry</button> : <>
      {failed > 0 && <span className="rounded bg-red-50 px-1.5 py-0.5 font-semibold text-red-800">{failed} failed</span>}
      {pending > 0 && <span className="text-slate-600">{pending} pending</span>}
      {sent > 0 && <span title="Accepted by the push provider; device delivery is unconfirmed" className="text-slate-600">{sent} provider accepted</span>}
    </>}
    {!checking && agendaError ? <div className="flex w-full flex-wrap items-center gap-2"><AlertMessage>{agendaError}</AlertMessage><Button variant="secondary" onClick={onRetry}>Retry check-in status</Button></div> : !checking && !known && <Button variant="secondary" onClick={onRetry}>Refresh readiness</Button>}
  </div>
}

const SHIFTS: Array<{ id: AgendaShiftId; title: string; icon: string }> = [
  { id: 'morning', title: 'Morning', icon: 'wb_sunny' },
  { id: 'afternoon', title: 'Afternoon', icon: 'wb_twilight' },
  { id: 'evening', title: 'Evening', icon: 'nights_stay' },
]

function SessionRow({ session: s, status, onOpen, onAssign, onReview, showZone }: {
  session: CalendarSession; status: CalendarStatusProps; showZone: boolean
} & CalendarActions) {
  const ready = calendarSessionReadiness(s, status.agenda)
  const known = ready.known && !status.checking && !status.agendaError
  const assignable = isAssignableCalendarSession(s)
  const flagged = known && ready.flagged.length > 0
  const students = [...ready.students].sort((a, b) => Number(b.hasHealthAlert) - Number(a.hasHealthAlert))
  const zone = showZone ? calendarSessionZoneLabel(s) : null
  const failed = !status.remindersLoading && !status.reminderError ? status.reminders.filter(r => r.courseId === s.courseId && s.childIds.includes(r.childId) && r.date === s.date).reduce((n, r) => n + r.failed, 0) : 0
  return <article aria-label={`${s.courseName}, ${formatTimeRange12h(s.start, s.end)}${s.cancelled ? ', cancelled' : ''}`}
    className={cn('grid grid-cols-[4.5rem_minmax(0,1fr)] border-b border-slate-100 last:border-b-0 sm:grid-cols-[5.5rem_minmax(0,1fr)]', s.cancelled ? 'bg-slate-50' : !s.childIds.length && assignable ? 'bg-teal-50/40' : 'bg-white')}>
    <div className="px-2 py-2.5 sm:px-3">
      <p className="whitespace-nowrap text-[11px] font-bold text-slate-900">{formatTime12h(s.start)}</p>
      <p className="whitespace-nowrap text-[10px] text-slate-500">{formatTime12h(s.end)}</p>
      {zone && <p title={s.timezone} className="text-[10px] text-slate-400">{zone}</p>}
    </div>
    <div className={cn('min-w-0 border-l-2 px-2.5 py-2 sm:px-3', s.cancelled ? 'border-l-slate-300' : flagged ? 'border-l-red-500' : 'border-l-teal-600')}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="min-w-0 flex-1"><h3 className="text-sm font-semibold text-slate-900">{s.courseName}</h3><p className="break-words text-[11px] text-slate-500">{s.location}{s.locationDetail ? ` · ${s.locationDetail}` : ''}{!s.cancelled && ` · ${s.childIds.length}${s.capacity == null ? '' : `/${s.capacity}`} assigned`}</p></div>
        <div className="flex shrink-0 items-center gap-1">
          {s.cancelled ? <button type="button" onClick={() => onOpen(s)} className="min-h-11 rounded-lg px-2 text-xs font-semibold text-teal-800">View change →</button> : <>
            {assignable && <button type="button" onClick={() => onAssign(s)} aria-label={`Assign student to ${s.courseName}, ${formatTime12h(s.start)}, ${s.remaining} open places`} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-dashed border-teal-200 bg-teal-50 px-2 text-xs font-semibold text-teal-800 hover:bg-teal-100">+{s.remaining} open</button>}
            {s.childIds.length > 0 && <button type="button" onClick={() => onOpen(s)} aria-label={`Open roster for ${s.courseName}, ${formatTime12h(s.start)}`} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-teal-800 hover:bg-teal-50">Roster<MaterialIcon name="arrow_forward" size={15}/></button>}
          </>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1 text-[10px] leading-4">
        {s.cancelled ? <span className="rounded bg-slate-200/60 px-1.5 text-slate-600">Cancelled</span> : <>
          {s.changed && <span className="rounded bg-slate-100 px-1.5 text-slate-600">Time changed</span>}
          {known && ready.flagged.length > 0 && <span className="rounded bg-red-50 px-1.5 font-semibold text-red-800">{ready.flagged.length} BUDS to review</span>}
          {known && ready.missingBuds.length > 0 && <span className="rounded bg-amber-50 px-1.5 text-amber-900">{ready.missingBuds.length} BUDS missing</span>}
          {known && ready.missingForms.length > 0 && <span className="rounded bg-amber-50 px-1.5 text-amber-900">{ready.missingForms.length} {ready.missingForms.length === 1 ? 'form' : 'forms'} missing</span>}
          {failed > 0 && <span className="rounded bg-red-50 px-1.5 text-red-800">{failed} push failed</span>}
          {s.childIds.length > 0 && !known && <span className="text-slate-500">{status.checking ? 'Checking BUDS…' : 'Check-in status unavailable'}</span>}
        </>}
      </div>
      {!s.cancelled && known && students.length > 0 && <details open={flagged || undefined} className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded text-xs text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 [&::-webkit-details-marker]:hidden">
          <span className="flex shrink-0 -space-x-1">{students.slice(0, 2).map(student => <ProfileAvatar key={student.childId} firstName={student.firstName} lastName={student.lastName} size="xs"/>)}</span>
          <span className="min-w-0 flex-1 truncate">{students.slice(0, 2).map(student => `${student.firstName} ${student.lastName}`).join(' · ')}{students.length > 2 && ` +${students.length - 2}`}</span>
          {students.some(student => student.hasMedicalFlag) && <span aria-label="Medical note on file" title="Medical note on file"><MaterialIcon name="health_and_safety" size={14} className="text-amber-800"/></span>}
          <MaterialIcon name="expand_more" size={16} className="shrink-0 transition-transform group-open:rotate-180"/>
        </summary>
        <div className="divide-y divide-slate-100 border-t border-slate-100">{students.map(student => {
          const reminder = status.reminders.find(r => r.courseId === s.courseId && r.childId === student.childId && r.date === s.date)
          return <div key={student.childId} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 py-1.5">
            <div className="min-w-0"><p className="flex items-center gap-1 text-xs font-semibold text-slate-900">{student.firstName} {student.lastName}{student.hasMedicalFlag && <span aria-label="Medical note on file" title="Medical note on file"><MaterialIcon name="health_and_safety" size={14} className="text-amber-800"/></span>}</p>
              <p className={cn('text-[10px]', ready.due && student.hasHealthAlert ? 'font-semibold text-red-800' : ready.due && student.budsMissing ? 'text-amber-900' : 'text-slate-500')}>{ready.due && student.hasHealthAlert ? 'BUDS to review' : ready.due && student.budsMissing ? 'BUDS missing' : !ready.due ? 'BUDS due on Session day' : student.budsRequired ? 'BUDS received' : 'No daily BUDS assigned'}{student.waiverMissing && ' · Form missing'}{!status.remindersLoading && !status.reminderError && reminder && (reminder.failed > 0 ? ` · ${reminder.failed} push failed` : reminder.pending > 0 ? ` · ${reminder.pending} push pending` : reminder.sent > 0 ? ` · ${reminder.sent} push sent to provider` : '')}</p>
            </div>
            {ready.due && student.hasHealthAlert && student.budsSubmissionId && <button type="button" onClick={() => onReview(student.budsSubmissionId!, s)} className="min-h-11 shrink-0 rounded-lg px-2 text-xs font-semibold text-red-800 underline">Review BUDS →</button>}
          </div>
        })}</div>
      </details>}
      {s.note && <p className="mt-0.5 text-[11px] text-slate-500">{s.note}</p>}
      {s.changed && assignable && <p className="mt-0.5 text-[10px] text-slate-500">Weekly assignment: {formatTime12h(s.recurringStart!)}.</p>}
    </div>
  </article>
}

function OpenTimesRow({ sessions, onAssign, onOpen, showZone }: {
  sessions: CalendarSession[]; showZone: boolean
} & Pick<CalendarActions, 'onAssign' | 'onOpen'>) {
  const first = sessions[0], last = sessions.at(-1)!
  const open = sessions.filter(s => isAssignableCalendarSession(s)).reduce((n, s) => n + (s.remaining ?? 0), 0)
  const zone = showZone ? calendarSessionZoneLabel(first) : null
  return <article aria-label={`${first.courseName}, ${sessions.length} unassigned times, ${formatTimeRange12h(first.start, last.end)}`} className="grid grid-cols-[4.5rem_minmax(0,1fr)] border-b border-slate-100 bg-teal-50/30 sm:grid-cols-[5.5rem_minmax(0,1fr)]">
    <div className="px-2 py-2.5 sm:px-3"><p className="whitespace-nowrap text-[11px] font-bold text-slate-900">{formatTime12h(first.start)}</p><p className="whitespace-nowrap text-[10px] text-slate-500">{formatTime12h(last.end)}</p>{zone && <p title={first.timezone} className="text-[10px] text-slate-400">{zone}</p>}</div>
    <div className="min-w-0 border-l-2 border-l-teal-600 px-2.5 py-2 sm:px-3">
      <h3 className="text-sm font-semibold text-slate-900">{first.courseName}</h3><p className="text-[11px] text-slate-500">{first.location}{first.locationDetail ? ` · ${first.locationDetail}` : ''}{first.changed && ' · Time changed'}</p>
      <details className="group"><summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded text-xs font-semibold text-teal-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 [&::-webkit-details-marker]:hidden"><span>{sessions.length} times{open ? ` · ${open} open places` : ' · No students'}</span><MaterialIcon name="expand_more" size={16} className="transition-transform group-open:rotate-180"/></summary>
        <div className="grid grid-cols-2 gap-1 border-t border-teal-100 pt-1">{sessions.map(s => <button key={s.id} type="button" onClick={() => isAssignableCalendarSession(s) ? onAssign(s) : onOpen(s)} aria-label={`${isAssignableCalendarSession(s) ? 'Assign student to' : 'Open roster for'} ${s.courseName}, ${formatTimeRange12h(s.start, s.end)}`} className="flex min-h-11 flex-wrap items-center justify-between gap-1 rounded-lg bg-white px-2 py-1 text-left text-[11px] text-teal-800 hover:bg-teal-50"><span>{formatTime12h(s.start)}</span><span className="font-semibold">{isAssignableCalendarSession(s) ? `${s.remaining} open →` : 'View →'}</span></button>)}</div>
      </details>
      {first.note && <p className="text-[11px] text-slate-500">{first.note}</p>}
    </div>
  </article>
}

export function DaySchedule({ date, sessions, status, onOpen, onAssign, onReview, showSummary = true, showHeading = true }: {
  date: string; sessions: CalendarSession[]; status: CalendarStatusProps; showSummary?: boolean; showHeading?: boolean
} & CalendarActions) {
  const headingId = useId()
  const zones = [...new Set(sessions.map(s => s.timezone))].sort()
  const rows = collapseCancelledCalendarSessions(sessions)
  return <section aria-labelledby={showHeading ? headingId : undefined} aria-label={showHeading ? undefined : 'Daily Sessions'}>
    {showHeading && <div className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-100 px-3 py-2 sm:px-4">
      <h2 id={headingId} className="text-sm font-semibold text-slate-900">{calendarDateLabel(date, { weekday: 'long', month: 'short', day: 'numeric' })}</h2>
      <span className="text-[11px] text-slate-500">{sessions.filter(s => s.childIds.length > 0 && !s.cancelled).length} assigned Sessions</span>
    </div>}
    {showSummary && <CalendarStatusBar sessions={sessions} {...status}/>}
    {!sessions.length ? <p className="px-4 py-6 text-sm text-slate-600">No saved Session times match this date and these filters. Choose another date or open Courses to add a schedule.</p> : <>
      <p className="px-3 py-1 text-[10px] text-slate-500 sm:px-4">{zones.length === 1 ? `Times in ${zones[0]}` : 'Location times · time zone shown beside each Session'}</p>
      {SHIFTS.map(shift => {
        const groups = groupCalendarOpenSessions(rows.filter(s => shiftForSession({ startTime: s.start }) === shift.id)).sort((a, b) => calendarSessionInstant(a[0]) - calendarSessionInstant(b[0]) || a[0].courseName.localeCompare(b[0].courseName))
        const count = groups.reduce((n, group) => n + group.length, 0)
        if (!groups.length) return null
        return <section key={shift.id} aria-label={`${shift.title} schedule`}>
          <header className="flex items-center justify-between gap-2 border-y border-slate-100 bg-slate-50 px-3 py-1.5 sm:px-4"><h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"><MaterialIcon name={shift.icon} size={16}/>{shift.title}</h3><span className="text-[10px] text-slate-500">{count} {count === 1 ? 'Session' : 'Sessions'}</span></header>
          {groups.map(group => group.length > 1 ? <OpenTimesRow key={group[0].id} sessions={group} showZone={zones.length > 1} onOpen={onOpen} onAssign={onAssign}/> : <SessionRow key={group[0].id} session={group[0]} showZone={zones.length > 1} status={status} onOpen={onOpen} onAssign={onAssign} onReview={onReview}/>)}
        </section>
      })}
    </>}
  </section>
}
