import { CalendarEmpty } from './CalendarEmpty'
import { LoadingSkeleton } from '../../ui/LoadingSkeleton'
import { useId } from 'react'
import type { InstructorAgenda } from '../../../lib/api/agenda'
import type { InstructorReminderStatus } from '../../../lib/api/instructorCalendar'
import { calendarDateLabel, calendarDates, calendarRange, calendarSessionReadiness, calendarSessionInstant, calendarSessionZoneLabel, collapseCancelledCalendarSessions, groupCalendarOpenSessions, isAssignableCalendarSession, type CalendarSession } from '../../../lib/instructorCalendar'
import { shiftForSession, type AgendaShiftId } from '../../../lib/instructorAgendaLayout'
import { formatTime12h, formatTimeRange12h } from '../../../lib/courseSchedule'
import { cn } from '../../../lib/cn'
import { ActionButton as Button } from '../../ui/ActionButton'
import { AlertMessage, Badge, MaterialIcon, ProfileAvatar } from '../../ui'

export interface CalendarStatusProps {
  agenda: InstructorAgenda | null
  checking: boolean
  agendaError: string | null
  reminders: InstructorReminderStatus[]
  remindersLoading: boolean
  reminderError: string | null
  onRetry: () => void
  onRetryAgenda: () => void
}
export interface CalendarActions {
  onOpen: (session: CalendarSession) => void
  onAssign: (session: CalendarSession) => void
  onReview: (submissionId: string, session: CalendarSession) => void
  onChange?: (session: CalendarSession) => void
  onMoveStudent?: (childId: string, session: CalendarSession) => void
}

export function CalendarDayStrip({ date, sessions, loading = false, onDate }: {
  date: string; sessions: CalendarSession[]; loading?: boolean; onDate: (date: string) => void
}) {
  const range = calendarRange('week', date)
  return <nav className="overflow-x-auto border-b border-slate-200 bg-white px-1.5 py-3 sm:px-3" aria-label="Select calendar date">
    <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
    {calendarDates(range.start, range.end).map(day => {
      const open = sessions.filter(s => s.date === day && isAssignableCalendarSession(s)).reduce((total, s) => total + (s.remaining ?? 0), 0)
      const active = day === date
      return <button type="button" key={day} onClick={() => onDate(day)} aria-pressed={active}
        aria-label={`${calendarDateLabel(day, { weekday: 'long', month: 'short', day: 'numeric' })}, ${loading ? 'availability pending' : `${open} open places`}`}
        className={cn('flex min-h-16 !min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-xs transition-colors', active ? 'bg-[#0B2545] text-white shadow-sm' : 'bg-slate-50 text-slate-600 hover:bg-slate-100')}>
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
} & CalendarStatusProps) {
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
  return <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-slate-100 bg-slate-50/60 px-3 py-2 text-[11px] sm:px-4" aria-label="Selected day readiness and reminders">
    <strong className="inline-flex items-center gap-1 text-slate-600"><MaterialIcon name="fact_check" size={16}/>Check-ins</strong>
    {checking ? <LoadingSkeleton label="Checking check-in status"><div className="h-5 w-20 rounded-lg bg-aqua-mist" /></LoadingSkeleton>
      : !known ? <span className="text-slate-500">Status unavailable</span> : <>
      {budsRequired > 0 && <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700"><MaterialIcon name="check_circle" size={13}/>{cleared} cleared</span>}
      {flagged > 0 && <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-red-200 bg-red-50 px-2 py-0.5 font-semibold text-red-700"><MaterialIcon name="priority_high" size={13}/>{flagged} to review</span>}
      {missing > 0 && <span className="whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">{missing} missing</span>}
      {forms > 0 && <span className="whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-800">{forms} {forms === 1 ? 'form' : 'forms'} missing</span>}
      {!entries.length ? <span className="text-slate-500">No assigned students</span> : !flagged && !missing && !forms ? <span className="text-slate-600">{states.some(s => !s.due) ? 'Due on Session day' : budsRequired ? 'Checks up to date' : 'No daily check-in assigned'}</span> : null}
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

function SessionRow({ session: s, status, onOpen, onAssign, onReview, onChange, onMoveStudent, showZone }: {
  session: CalendarSession; status: CalendarStatusProps; showZone: boolean
} & CalendarActions) {
  const ready = calendarSessionReadiness(s, status.agenda)
  const known = ready.known && !status.checking && !status.agendaError
  const assignable = isAssignableCalendarSession(s)
  const full = !s.cancelled && s.capacity != null && s.childIds.length >= s.capacity
  const flagged = known && ready.flagged.length > 0
  const students = [...ready.students].sort((a, b) => Number(b.hasHealthAlert) - Number(a.hasHealthAlert))
  const budsClearedCount = ready.due ? students.filter(student => student.budsRequired && !student.budsMissing && !student.hasHealthAlert).length : 0
  const budsMissingCount = ready.due ? ready.missingBuds.length : 0
  const budsReviewCount = ready.due ? ready.flagged.length : 0
  const zone = showZone ? calendarSessionZoneLabel(s) : null
  const failed = !status.remindersLoading && !status.reminderError ? status.reminders.filter(r => r.courseId === s.courseId && s.childIds.includes(r.childId) && r.date === s.date).reduce((n, r) => n + r.failed, 0) : 0
  return <article aria-label={`${s.courseName}, ${formatTimeRange12h(s.start, s.end)}${s.cancelled ? ', cancelled' : ''}`}
    className={cn('relative mx-2 my-2 grid grid-cols-[4.75rem_minmax(0,1fr)] overflow-hidden rounded-2xl border shadow-[0_3px_12px_-6px_rgba(2,132,199,0.35)] sm:mx-3 sm:grid-cols-[5.75rem_minmax(0,1fr)]', s.cancelled ? 'border-slate-200 bg-slate-50' : flagged ? 'border-red-200 bg-red-50/60' : !s.childIds.length && assignable ? 'border-amber-200 bg-amber-50/70' : 'border-sky-100 bg-[#F0F9FF]')}>
    {!s.cancelled && <span aria-hidden="true" className={cn('absolute bottom-3 left-2 top-3 z-10 w-1 rounded-full', flagged ? 'bg-red-500' : assignable && !s.childIds.length ? 'bg-orange-500' : 'bg-sky-600')} />}
    <div className="bg-white/35 px-2.5 py-3 pl-4 sm:px-3 sm:pl-5">
      <p className="whitespace-nowrap text-[11px] font-bold text-slate-900">{formatTime12h(s.start)}</p>
      <p className="whitespace-nowrap text-[11px] text-slate-500">{formatTime12h(s.end)}</p>
      {zone && <p title={s.timezone} className="text-[11px] text-slate-400">{zone}</p>}
    </div>
    <div className="min-w-0 px-3 py-3 sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="w-full min-w-0 sm:w-auto sm:flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="min-w-0 break-words text-sm font-bold text-slate-900">{s.courseName}</h3>{!s.cancelled && <span className={cn('whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-sm', full ? 'bg-primary text-on-primary' : 'bg-white text-sky-800')}>{full ? `Full · ${s.childIds.length}/${s.capacity}` : `${s.childIds.length}${s.capacity == null ? '' : `/${s.capacity}`} assigned`}</span>}</div><p className="break-words text-[11px] text-slate-500">{s.location}{s.locationDetail ? ` · ${s.locationDetail}` : ''}</p></div>
        <div className="flex w-full flex-wrap items-center gap-2 pt-2 sm:w-auto sm:shrink-0 sm:justify-end sm:pt-0">
          {s.cancelled ? <Button size="sm" variant="ghost" onClick={() => onChange ? onChange(s) : onOpen(s)} className="rounded-lg px-3 text-xs text-sky-800">Edit change →</Button> : <>
            {assignable && <Button size="sm" variant="secondary" onClick={() => onAssign(s)} aria-label={`Assign student to ${s.courseName}, ${formatTime12h(s.start)}, ${s.remaining} open places`} className="flex-auto whitespace-nowrap border-amber-200 bg-amber-50 px-3 text-sm text-amber-800 hover:bg-amber-100 sm:flex-none">+{s.remaining} open</Button>}
            {onChange && <Button size="sm" variant="secondary" onClick={() => onChange(s)} className="flex-auto whitespace-nowrap px-3 text-sm sm:flex-none">Change</Button>}
            {s.childIds.length > 0 && <Button size="sm" onClick={() => onOpen(s)} aria-label={`Open roster for ${s.courseName}, ${formatTime12h(s.start)}`} trailingIcon={<MaterialIcon name="arrow_forward" size={15}/>} className="flex-auto whitespace-nowrap px-3 text-sm sm:flex-none">Roster</Button>}
          </>}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1 text-[11px] leading-4 empty:hidden">
        {s.cancelled ? <span className="rounded bg-slate-200/60 px-1.5 text-slate-600">Cancelled</span> : <>
          {s.changed && <span className="rounded bg-slate-100 px-1.5 text-slate-600">Time changed</span>}
          {known && ready.flagged.length > 0 && <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-red-200 bg-red-50 px-2 py-0.5 font-semibold text-red-700"><MaterialIcon name="priority_high" size={12}/>{ready.flagged.length} to review</span>}
          {known && ready.missingBuds.length > 0 && <span className="whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-800">{ready.missingBuds.length} {ready.missingBuds.length === 1 ? 'check-in' : 'check-ins'} missing</span>}
          {known && ready.missingForms.length > 0 && <span className="whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-800">{ready.missingForms.length} {ready.missingForms.length === 1 ? 'form' : 'forms'} missing</span>}
          {failed > 0 && <span className="whitespace-nowrap rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-red-700">{failed} {failed === 1 ? 'reminder' : 'reminders'} not delivered</span>}
          {s.childIds.length > 0 && !known && <span className="text-slate-500">{status.checking ? 'Checking check-ins…' : 'Check-in status unavailable'}</span>}
        </>}
      </div>
      {!s.cancelled && known && students.length > 0 && <details open={flagged || undefined} className="group mt-3 border-t border-sky-200/70 pt-1">
        <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-1.5 rounded text-xs text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-800 [&::-webkit-details-marker]:hidden">
          <span className="flex shrink-0 -space-x-1">{students.slice(0, 2).map(student => <ProfileAvatar key={student.childId} firstName={student.firstName} lastName={student.lastName} size="xs"/>)}</span>
          <span className="min-w-28 flex-1 truncate">{students.slice(0, 2).map(student => `${student.firstName} ${student.lastName}`).join(' · ')}{students.length > 2 && ` +${students.length - 2}`}</span>
          {students.some(student => student.budsRequired) && ready.due && <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold"><span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-emerald-700"><MaterialIcon name="check" size={11}/>{budsClearedCount} cleared</span>{budsMissingCount > 0 && <span className="whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-amber-800">{budsMissingCount} missing</span>}{budsReviewCount > 0 && <span className="whitespace-nowrap rounded-full border border-red-200 bg-red-50 px-1.5 py-0.5 text-red-700">{budsReviewCount} review</span>}</span>}
          {students.some(student => student.hasMedicalFlag) && <span aria-label="Medical note on file" title="Medical note on file"><MaterialIcon name="health_and_safety" size={14} className="text-amber-800"/></span>}
          <MaterialIcon name="expand_more" size={16} className="shrink-0 transition-transform group-open:rotate-180"/>
        </summary>
        <div className="divide-y divide-slate-100 border-t border-slate-100">{students.map(student => {
          const reminder = status.reminders.find(r => r.courseId === s.courseId && r.childId === student.childId && r.date === s.date)
          const budsState = !ready.due ? { label: 'Due on Session day', tone: 'neutral' as const }
            : !student.budsRequired ? { label: 'Not assigned', tone: 'neutral' as const }
              : student.hasHealthAlert ? { label: 'Review', tone: 'danger' as const }
                : student.budsMissing ? { label: 'Missing', tone: 'warning' as const }
                  : { label: 'Cleared', tone: 'success' as const }
          const submissionId = student.budsSubmissionId
          return <div key={student.childId} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 py-1.5">
            <div className="min-w-0"><p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-900">{student.firstName} {student.lastName}{student.hasMedicalFlag && <span aria-label="Medical note on file" title="Medical note on file"><MaterialIcon name="health_and_safety" size={14} className="text-amber-800"/></span>}<Badge tone={budsState.tone} className="h-5 px-2 text-[11px]" onClick={submissionId ? () => onReview(submissionId, s) : budsState.label === 'Missing' ? () => onOpen(s) : undefined} aria-label={`${student.firstName} ${student.lastName}: ${budsState.label}${submissionId ? ', review signed check-in' : budsState.label === 'Missing' ? ', open Session roster' : ''}`}>{budsState.label}</Badge></p>
              <p className={cn('text-[11px]', ready.due && student.hasHealthAlert ? 'font-semibold text-red-800' : ready.due && student.budsMissing ? 'text-amber-900' : 'text-slate-500')}>{ready.due && student.hasHealthAlert ? 'Check-in to review' : ready.due && student.budsMissing ? 'Check-in missing' : !ready.due ? 'Check-in due on Session day' : student.budsRequired ? 'Check-in received' : 'No daily check-in assigned'}{student.waiverMissing && ' · Form missing'}{!status.remindersLoading && !status.reminderError && reminder && (reminder.failed > 0 ? ` · Reminder not delivered` : reminder.pending > 0 ? ` · Reminder pending` : reminder.sent > 0 ? ` · Reminder sent` : '')}</p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">{ready.due && student.hasHealthAlert && student.budsSubmissionId && <Button size="sm" variant="ghost" onClick={() => onReview(student.budsSubmissionId!, s)} className="rounded-full px-3 text-xs text-red-800 underline">Review check-in →</Button>}{onMoveStudent && student.slotStartTime !== s.recurringStart && <Button size="sm" variant="ghost" onClick={() => onMoveStudent(student.childId, s)} className="rounded-full px-3 text-xs text-sky-800 underline">{student.slotStartTime ? 'Move weekly time' : 'Assign weekly time'}</Button>}</div>
          </div>
        })}</div>
      </details>}
      {s.note && <p className="mt-0.5 text-[11px] text-slate-500">{s.note}</p>}
      {s.changed && assignable && <p className="mt-0.5 text-[11px] text-slate-500">Weekly assignment: {formatTime12h(s.recurringStart!)}.</p>}
    </div>
  </article>
}

function OpenTimesRow({ sessions, onAssign, onChange, showZone }: {
  sessions: CalendarSession[]; showZone: boolean
} & Pick<CalendarActions, 'onAssign' | 'onChange'>) {
  const first = sessions[0], last = sessions.at(-1)!
  const open = sessions.filter(s => isAssignableCalendarSession(s)).reduce((n, s) => n + (s.remaining ?? 0), 0)
  const zone = showZone ? calendarSessionZoneLabel(first) : null
  return <article aria-label={`${first.courseName}, ${sessions.length} unassigned times, ${formatTimeRange12h(first.start, last.end)}`} className="grid grid-cols-[4.5rem_minmax(0,1fr)] border-b border-slate-100 bg-sky-50/30 sm:grid-cols-[5.5rem_minmax(0,1fr)]">
    <div className="px-2 py-2.5 sm:px-3"><p className="whitespace-nowrap text-[11px] font-bold text-slate-900">{formatTime12h(first.start)}</p><p className="whitespace-nowrap text-[11px] text-slate-500">{formatTime12h(last.end)}</p>{zone && <p title={first.timezone} className="text-[11px] text-slate-400">{zone}</p>}</div>
    <div className="min-w-0 border-l-2 border-l-sky-600 px-2.5 py-2 sm:px-3">
      <h3 className="text-sm font-semibold text-slate-900">{first.courseName}</h3><p className="text-[11px] text-slate-500">{first.location}{first.locationDetail ? ` · ${first.locationDetail}` : ''}{first.changed && ' · Time changed'}</p>
      <details className="group"><summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-2 rounded text-xs font-semibold text-sky-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-800 [&::-webkit-details-marker]:hidden"><span>{sessions.length} times{open ? ` · ${open} open places` : ' · No students'}</span><MaterialIcon name="expand_more" size={16} className="transition-transform group-open:rotate-180"/></summary>
        <div className="grid grid-cols-2 gap-1 border-t border-sky-50 pt-1">{sessions.map(s => <div key={s.id} className="flex min-h-11 items-center justify-between gap-1 rounded-lg bg-white px-2 py-1 text-[11px] text-sky-800"><span>{formatTime12h(s.start)}</span><span className="flex items-center gap-1"><Button size="sm" variant="ghost" onClick={() => onAssign(s)} aria-label={`Assign student to ${s.courseName}, ${formatTimeRange12h(s.start, s.end)}`} className="min-h-11 rounded-full px-2 text-xs text-sky-800 hover:bg-sky-50">{s.remaining} open</Button>{onChange && <Button size="sm" variant="ghost" onClick={() => onChange(s)} className="min-h-11 rounded-full px-2 text-xs text-sky-800 hover:bg-sky-50">Change</Button>}</span></div>)}</div>
      </details>
      {first.note && <p className="text-[11px] text-slate-500">{first.note}</p>}
    </div>
  </article>
}

export function DaySchedule({ date, sessions, status, onOpen, onAssign, onReview, onChange, onMoveStudent, showSummary = true, showHeading = true }: {
  date: string; sessions: CalendarSession[]; status: CalendarStatusProps; showSummary?: boolean; showHeading?: boolean
} & CalendarActions) {
  const headingId = useId()
  const zones = [...new Set(sessions.map(s => s.timezone))].sort()
  const rows = collapseCancelledCalendarSessions(sessions)
  return <section aria-labelledby={showHeading ? headingId : undefined} aria-label={showHeading ? undefined : 'Daily Sessions'}>
    {showHeading && <div className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-100 px-3 py-2 sm:px-4">
      <h2 id={headingId} className="text-sm font-semibold text-slate-900">{calendarDateLabel(date, { weekday: 'long', month: 'short', day: 'numeric' })}</h2>
      <span className="text-[11px] text-slate-500">{sessions.filter(s => s.childIds.length > 0 && !s.cancelled).length} with students</span>
    </div>}
    {showSummary && <CalendarStatusBar sessions={sessions} {...status}/>}
    {!sessions.length ? <CalendarEmpty /> : <>
      <p className="px-3 py-1 text-[11px] text-slate-500 sm:px-4">{zones.length === 1 ? `Times in ${zones[0]}` : 'Location times · time zone shown beside each Session'}</p>
      {SHIFTS.map(shift => {
        const groups = groupCalendarOpenSessions(rows.filter(s => shiftForSession({ startTime: s.start }) === shift.id)).sort((a, b) => calendarSessionInstant(a[0]) - calendarSessionInstant(b[0]) || a[0].courseName.localeCompare(b[0].courseName))
        const count = groups.reduce((n, group) => n + group.length, 0)
        if (!groups.length) return null
        return <section key={shift.id} aria-label={`${shift.title} schedule`}>
          <header className="flex items-center justify-between gap-2 border-y border-slate-100 bg-white px-3 py-3 sm:px-4"><h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-800"><MaterialIcon name={shift.icon} size={19} className="text-orange-500"/>{shift.title}</h3><span className="text-xs font-semibold text-slate-500">{count} {count === 1 ? 'Session' : 'Sessions'}</span></header>
          {groups.map(group => group.length > 1 ? <OpenTimesRow key={group[0].id} sessions={group} showZone={zones.length > 1} onAssign={onAssign} onChange={onChange}/> : <SessionRow key={group[0].id} session={group[0]} showZone={zones.length > 1} status={status} onOpen={onOpen} onAssign={onAssign} onReview={onReview} onChange={onChange} onMoveStudent={onMoveStudent}/>)}
        </section>
      })}
    </>}
  </section>
}
