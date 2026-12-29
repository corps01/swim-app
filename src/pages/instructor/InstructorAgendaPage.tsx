import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { useCallback, useEffect, useState } from 'react'
import { InstructorAgendaHeroCard } from '../../components/instructor/InstructorAgendaHeroCard'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { CalendarViewPicker, MonthlyCalendar, WeeklyCalendar } from '../../components/instructor/calendar/CalendarViews'
import { CalendarDayStrip, CalendarPrimaryAction, CalendarStatusBar, DaySchedule, type CalendarStatusProps } from '../../components/instructor/calendar/DaySchedule'
import { SessionDateChangeDialog } from '../../components/instructor/calendar/SessionDateChangeDialog'
import { cn } from '../../lib/cn'
import { AlertMessage, EmptyState, MaterialIcon, Popup } from '../../components/ui'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { fetchInstructorAgenda } from '../../lib/api/agenda'
import { fetchInstructorCalendar, fetchInstructorReminderStatus } from '../../lib/api/instructorCalendar'
import { instructorCalendarPath, instructorCourseDetailPath, instructorSessionPath, instructorSubmissionPath, instructorTimeSlotPath } from '../../lib/appNavigation'
import { calendarDateLabel, calendarDates, calendarRange, calendarSessionReadiness, isAssignableCalendarSession, shiftCalendarDate, shiftCalendarMonth, type CalendarSession, type InstructorCalendarView } from '../../lib/instructorCalendar'
import { useCalendarQuery } from '../../hooks/useCalendarQuery'
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton'
import { formatDeviceCalendarDateKey, isCalendarDateKey } from '../../lib/timeZone/calendar'
import { useDeviceTimeZone } from '../../lib/timeZone/device'
import { fetchInstructorBookingRequests, reviewBookingRequest, watchBookings, type InstructorBookingRequest } from '../../lib/api/bookingRequests'
import { weekdayLong, formatTime12h } from '../../lib/courseSchedule'

interface InstructorAgendaPageProps { onNavigate: (path: string) => void; onNewCourse: () => void }

export function InstructorAgendaPage({ onNavigate, onNewCourse }: InstructorAgendaPageProps) {
  const { search, navigate, replace } = useAppPath(), { user } = useAuth()
  const deviceZone = useDeviceTimeZone(), today = formatDeviceCalendarDateKey()
  const params = new URLSearchParams(search), rawDate = params.get('date'), rawView = params.get('view')
  const date = isCalendarDateKey(rawDate) ? rawDate : today
  const view: InstructorCalendarView = rawView === 'week' || rawView === 'month' ? rawView : 'day'
  const courseId = params.get('course') ?? '', location = params.get('location') ?? '', availableOnly = params.get('available') === '1'
  const currentPath = instructorCalendarPath({ date, view, courseId, location, availableOnly })
  const { start, end } = calendarRange(view, date)
  const rangeKey = `${start}:${end}`
  const [changingSession, setChangingSession] = useState<CalendarSession | null>(null)
  const [reviewError,setReviewError]=useState('')
  const [bookingRequests, setBookingRequests] = useState<InstructorBookingRequest[]>([])
  const [bookingRequestBusy, setBookingRequestBusy] = useState<string | null>(null)
  const [requestsLoading, setRequestsLoading] = useState(true)
  const instructorId = user?.id ?? ''
  const loadCalendar = useCallback(() => fetchInstructorCalendar(instructorId, start, end), [instructorId, start, end])
  const loadAgenda = useCallback(() => fetchInstructorAgenda(date), [date])
  const loadReminders = useCallback(() => fetchInstructorReminderStatus(date), [date])
  const calendar = useCalendarQuery(user?.id ? rangeKey : '', loadCalendar)
  const agenda = useCalendarQuery(user?.id ? date : '', loadAgenda)
  const reminders = useCalendarQuery(user?.id ? date : '', loadReminders)
  const loading = calendar.loading, checking = agenda.loading || loading
  const calendarError = calendar.error, agendaError = agenda.error
  const courses = calendar.data?.courses ?? calendar.lastData?.courses ?? []
  const all = calendar.data?.sessions ?? []
  const unassigned = (calendar.data?.unassigned ?? calendar.lastData?.unassigned ?? []).filter(row => !courseId || row.courseId === courseId)

  useEffect(() => {
    if (rawDate !== date || (rawView && !['day', 'week', 'month'].includes(rawView))) replace(currentPath)
  }, [rawDate, rawView, date, currentPath, replace])

  function refreshSession(session: CalendarSession) {
    setChangingSession(null)
    calendar.invalidate(key => {
      const [rangeStart, rangeEnd] = key.split(':')
      return session.date >= rangeStart && session.date <= rangeEnd
    })
    agenda.invalidate(key => key === session.date)
    reminders.invalidate(key => key === session.date)
  }

  const scoped = all.filter(s => (!courseId || s.courseId === courseId) && (!location || s.location === location))
  const daily = scoped.filter(s => s.date === date)
  const assigned = daily.filter(s => s.childIds.length > 0)
  const visibleDaily = availableOnly && view !== 'day' ? daily.filter(s => isAssignableCalendarSession(s)) : daily
  const planned = availableOnly ? scoped.filter(s => isAssignableCalendarSession(s)) : scoped
  const knownAgenda = agenda.data ?? null
  const selectedCourseIds = new Set(courses.filter(c => (!courseId || c.id === courseId) && (!location || (c.location?.trim() || 'Location not set') === location)).map(c => c.id))
  const scopedReminders = reminders.data?.filter(r => selectedCourseIds.has(r.courseId)) ?? []
  const readiness = daily.filter(s => !s.cancelled && s.childIds.length > 0).map(s => calendarSessionReadiness(s, knownAgenda))
  const alertCount = readiness.flatMap(r => r.students.filter(s => (r.due && (s.budsMissing || s.hasHealthAlert)) || s.waiverMissing)).length
  const statsKnown = !checking && !agendaError && !calendarError && readiness.every(r => r.known)
  const change = (patch: Partial<{ date: string; view: InstructorCalendarView; courseId: string; location: string; availableOnly: boolean }>) => navigate(instructorCalendarPath({ date, view, courseId, location, availableOnly, ...patch }))
  const onOpen = (s: CalendarSession) => onNavigate(s.cancelled ? instructorCourseDetailPath(s.courseId, { date: s.date, tab: 'schedule', from: 'deck', returnTo: currentPath }) : instructorSessionPath(s.courseId, s.date, { slotStart: s.recurringStart ? s.start : undefined, from: currentPath }))
  const onAssign = (s: CalendarSession) => onNavigate(instructorTimeSlotPath(s.courseId, s.recurringStart!, { day: s.day, date: s.date, sessionStart: s.start, from: currentPath }))
  const locations = [...new Set(courses.map(c => c.location?.trim() || 'Location not set'))].sort()
  // Cards rise on arrival only; flicking between days stays instant.
  const [firstDate] = useState(date)
  const shift = (direction: number) => change({ date: view === 'month' ? shiftCalendarMonth(date, direction) : shiftCalendarDate(date, direction * (view === 'week' ? 7 : 1)) })
  const retryStatus = () => reminders.invalidate(key => key === date)
  const retryAgenda = () => agenda.invalidate(key => key === date)
  const [requestVersion, refreshRequests] = useState(0)
  const [loadError, setLoadError] = useState('')
  useEffect(() => {
    if (!instructorId) return
    const reload = () => { setRequestsLoading(true); refreshRequests(v => v + 1) }
    const unsubscribe = watchBookings(instructorId, true, reload)
    window.addEventListener('refresh-bookings', reload)
    window.addEventListener('focus', reload)
    return () => { unsubscribe(); window.removeEventListener('focus', reload); window.removeEventListener('refresh-bookings', reload) }
  }, [instructorId])
  useEffect(() => {
    if (!instructorId) return
    let current = true
    void fetchInstructorBookingRequests().then(rows => {
      if (current) { setBookingRequests(rows); setLoadError(''); setRequestsLoading(false) }
    }).catch(() => { if (current) { setLoadError('Unable to load requests.'); setRequestsLoading(false) } })
    return () => { current = false }
  }, [instructorId, requestVersion])

  const [decliningId, setDecliningId] = useState<string | null>(null)
  async function reviewRequest(request: InstructorBookingRequest, action: 'approve' | 'decline') {
    if (bookingRequestBusy) return
    setReviewError('')
    setBookingRequestBusy(request.id)
    try {
      const { status } = await reviewBookingRequest({ requestId: request.id, action })
      setBookingRequests(rows => status === 'waitlisted'
        ? rows.filter(row => row.id !== request.id)
        : rows.map(row => row.id === request.id ? { ...row, status } : row))
      if (action === 'approve' && status !== 'approved') {
        setReviewError(status === 'waitlisted'
          ? 'The last spot was taken. This student is on the waitlist.'
          : 'The last spot was taken. This request was closed.')
      }
      if (status === 'approved') {
        calendar.invalidate(() => true)
        agenda.invalidate(() => true)
        reminders.invalidate(() => true)
      }
    } catch (e) {
      setReviewError(e instanceof Error ? e.message : 'Could not review request')
    } finally {
      setBookingRequestBusy(null)
      setRequestsLoading(true)
      refreshRequests(v => v + 1)
    }
  }

  const incoming = bookingRequests.filter(r => r.status === 'pending_review')
  const reviewed = bookingRequests.filter(r => r.status !== 'pending_review')
  function bookingRow(r: InstructorBookingRequest) {
    const initials = r.swimmer_name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'S'
    const outcome = r.status === 'declined' ? 'Declined' : r.payment_status === 'refunded' ? 'Refunded' :
      r.payment_status === 'paid' ? 'Accepted · Paid' : r.payment_status === 'pending_paypal' ? 'Accepted · Payment processing' : 'Accepted · Awaiting payment'
    return r.status === 'pending_review' ? <article key={r.id} className="min-w-0 rounded-2xl border border-border bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-slate-200 text-sm font-bold text-slate-800">{initials}</div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="min-w-0 break-words text-base font-bold text-slate-900">{r.swimmer_name}</h3>
              <span className="min-w-0 break-words rounded-xl bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">{r.course_name}{r.course_type ? ` · ${r.course_type}` : ''}</span>
            </div>
            <p className="mt-1 text-sm text-slate-700">{weekdayLong(r.day_of_week)} · {formatTime12h(r.slot_start_time)} · {r.duration_minutes} min · {r.facility_name || 'Location to confirm'}</p>
          </div>
        </div>
        {decliningId === r.id ? <div className="grid w-full gap-2 sm:w-auto sm:shrink-0">
          <p className="text-sm font-semibold text-slate-900">Decline this request? The family is told right away.</p>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Button variant="secondary" className="whitespace-nowrap px-3" disabled={!!bookingRequestBusy} onClick={() => setDecliningId(null)}>Keep request</Button>
            <Button className="whitespace-nowrap bg-red-600 px-3 hover:bg-red-700" disabled={!!bookingRequestBusy} onClick={() => { setDecliningId(null); void reviewRequest(r, 'decline') }}>Yes, decline</Button>
          </div>
        </div> : <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0">
          <Button variant="secondary" disabled={!!bookingRequestBusy} onClick={() => setDecliningId(r.id)}>Decline</Button>
          <Button disabled={!r.swimmer_id || !!bookingRequestBusy} onClick={() => void reviewRequest(r, 'approve')}>Accept</Button>
        </div>}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-slate-200 pt-3 text-sm text-slate-600">
        <MaterialIcon name="person" size={17} className="text-slate-500" />
        <span>Parent: <strong className="font-semibold text-slate-900">{r.parent_name}</strong></span>
        <span aria-hidden="true" className="hidden text-slate-400 sm:inline">·</span>
        <a className="break-all text-secondary underline-offset-2 hover:underline" href={`mailto:${r.parent_email}`}>{r.parent_email}</a>
      </div>
      {r.parent_note && <p className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">{r.parent_note}</p>}
    </article> : <article key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
      <div className="min-w-0">
        <h3 className="font-semibold text-slate-900">{r.swimmer_name} · {r.course_name}</h3>
        <p className="mt-1 break-words text-slate-600">{weekdayLong(r.day_of_week)} · {formatTime12h(r.slot_start_time)} · {r.duration_minutes} min · {r.parent_name} ({r.parent_email})</p>
      </div>
      <span className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${r.status === 'declined' || r.payment_status === 'refunded' ? 'bg-slate-100 text-slate-700' : r.payment_status === 'paid' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-950'}`}>{outcome}</span>
    </article>
  }
  const status: CalendarStatusProps = {
    agenda: knownAgenda, checking, agendaError: agendaError ?? null,
    reminders: scopedReminders, remindersLoading: reminders.loading,
    reminderError: reminders.error ?? null, onRetry: retryStatus, onRetryAgenda: retryAgenda,
  }
  const actions = {
    onOpen, onAssign,
    onChange: (session: CalendarSession) => setChangingSession(session),
    onMoveStudent: (childId: string, session: CalendarSession) => onNavigate(instructorCourseDetailPath(session.courseId, { date: session.date, tab: 'schedule', from: 'deck', returnTo: currentPath, childId })),
    onReview: (id: string, session: CalendarSession) => onNavigate(instructorSubmissionPath(id, { from: 'deck', courseId: session.courseId, date: session.date, returnTo: currentPath })),
  }

  return <InstructorShell activeTab="agenda" onNavigate={onNavigate} instructorName={user?.fullName ?? 'Instructor'} screenTitle="Calendar" wideContent>
    <div className="space-y-4 px-margin-screen pb-6 pt-5">
      <InstructorAgendaHeroCard compact instructorName={user?.fullName ?? 'Instructor'} timeZone={deviceZone}
        sessions={knownAgenda?.sessions ?? []} loading={loading || !statsKnown}
        facilityLabel={location || (locations.length === 1 ? locations[0] : 'Your schedule')}
        dateLabel={calendarDateLabel(date, { weekday: 'long', month: 'short', day: 'numeric' })}
        metrics={{ sessionCount: assigned.filter(s => !s.cancelled).length, swimmerCount: new Set(daily.filter(s => !s.cancelled).flatMap(s => s.childIds)).size, safetyFlags: alertCount }}/>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label="Instructor calendar">
        <div className="border-b border-slate-200 p-2.5 sm:p-3">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Button variant="secondary" className="size-11 shrink-0 rounded-lg border-0 bg-slate-100 p-0 text-slate-700 hover:bg-slate-200/80" aria-label={`Previous ${view}`} onClick={() => shift(-1)}><MaterialIcon name="chevron_left" size={20}/></Button>
              <Button variant="secondary" className="rounded-lg border-0 bg-sky-100/80 px-3 font-medium text-sky-900 hover:bg-sky-100" onClick={() => change({ date: today })}>Today</Button>
              <Button variant="secondary" className="size-11 shrink-0 rounded-lg border-0 bg-slate-100 p-0 text-slate-700 hover:bg-slate-200/80" aria-label={`Next ${view}`} onClick={() => shift(1)}><MaterialIcon name="chevron_right" size={20}/></Button>
              <h2 className="min-w-0 truncate pl-1 text-sm font-bold text-slate-900 sm:text-base">{calendarDateLabel(date, { month: 'long', year: 'numeric' })}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 md:justify-end">
              <CalendarViewPicker view={view} onChange={next => change({ view: next })}/>
              <Popup title="Calendar filters" trigger={open => {
                const active = Boolean(courseId || location || (availableOnly && view !== 'day'))
                return <button type="button" onClick={open} aria-label={active ? 'Filters, active' : 'Filters'} title="Filters" className={cn('grid size-11 shrink-0 place-items-center rounded-lg border focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary', active ? 'border-primary bg-primary text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50')}><MaterialIcon name="filter_list" size={20}/></button>
              }}>
                {close => <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-slate-600">Course<select value={courseId} onChange={e => change({ courseId: e.target.value })} className="min-h-11 min-w-0 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"><option value="">All Courses</option>{courses.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select></label>
            {locations.length > 1 || location ? <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-slate-600">Location<select value={location} onChange={e => change({ location: e.target.value })} className="min-h-11 min-w-0 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"><option value="">All locations</option>{locations.map(l => <option key={l}>{l}</option>)}</select></label> : <div className="flex items-end gap-2 pb-2 text-xs text-slate-500"><MaterialIcon name="location_on" size={16}/>{locations[0] || 'Course locations'}</div>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            {view !== 'day' && <label className="flex min-h-11 items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={availableOnly} onChange={e => change({ availableOnly: e.target.checked })} className="size-4 accent-sky-800"/>Available recurring places only</label>}
          </div>

                  <Button onClick={close}>Done</Button>
                </div>}
              </Popup>
            <CalendarPrimaryAction sessions={daily} {...status} actions={actions}/>
            </div>
          </div>
        </div>
        {(unassigned.length > 0 || requestsLoading || loadError || reviewError || bookingRequests.length > 0) && (
          <div className="grid gap-3 px-3 py-3">
            {unassigned.length > 0 && <section aria-label="Students without a weekly time" className="rounded-2xl border border-border bg-white p-4 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><MaterialIcon name="pending_actions" size={20} className="text-amber-700"/>Students without a weekly time</h2>
              <p className="mt-1 text-sm text-slate-600">They won’t appear on your calendar or roster until you choose one.</p>
              <ul className="mt-3 grid gap-2">{unassigned.map(row => <li key={row.courseId} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 text-sm text-slate-900"><strong>{courses.find(c => c.id === row.courseId)?.name}</strong> · {row.count} {row.count === 1 ? 'student' : 'students'}</span>
                <Button size="sm" variant="secondary" onClick={() => onNavigate(instructorCourseDetailPath(row.courseId, { tab: 'schedule', from: 'deck', returnTo: currentPath }))}>Choose a time</Button>
              </li>)}</ul>
            </section>}
            {(requestsLoading || loadError || reviewError || bookingRequests.length > 0) && <section id="incoming-bookings" aria-label="Incoming bookings" className="stagger grid min-w-0 scroll-mt-24 gap-3 text-slate-900">
              {(loadError || reviewError) && <AlertMessage>{loadError || reviewError}</AlertMessage>}
              {requestsLoading && !bookingRequests.length ? <SkeletonCards layout="session" count={1} label="Loading incoming bookings…" /> : incoming.map(bookingRow)}
              {reviewed.length > 0 && <Popup title="Reviewed bookings" trigger={open => <Button variant="secondary" className="justify-self-start" onClick={open}>Reviewed bookings ({reviewed.length})</Button>}>
                <div className="divide-y divide-slate-200">{reviewed.map(bookingRow)}</div>
              </Popup>}
            </section>}
          </div>
        )}
        <div className={view === 'month' ? 'hidden' : view === 'week' ? 'md:hidden' : undefined}>
          <CalendarDayStrip date={date} sessions={scoped} loading={loading || Boolean(calendarError)} onDate={next => change({ date: next })}/>
        </div>
        {loading ? <PlannerSkeleton view={view} date={date} /> : calendarError ? <div className="space-y-2 p-5"><AlertMessage>{calendarError}</AlertMessage><Button variant="secondary" onClick={() => calendar.invalidate(key => key === rangeKey)}>Retry calendar</Button></div> : !courses.length ? <div className="p-5"><EmptyState title="Create your first Course" description="Add a schedule to see Sessions, daily check-ins and available places here." action={<Button onClick={onNewCourse}>Create Course</Button>}/></div> : view === 'day' ? <>
          <DaySchedule stagger={date === firstDate} date={date} sessions={daily} status={status} showHeading={false} {...actions}/>
        </> : view === 'week' ? <>
          <div className="hidden md:block"><CalendarStatusBar sessions={daily} {...status}/></div>
          <WeeklyCalendar sessions={planned} date={date} onDate={next => change({ date: next })} status={status} onOpen={onOpen} onAssign={onAssign} onChange={actions.onChange} availableOnly={availableOnly}/>
          <div className="md:hidden"><DaySchedule stagger={date === firstDate} date={date} sessions={visibleDaily} status={status} showHeading={false} {...actions}/></div>
        </> : <div className="grid items-start lg:grid-cols-2"><MonthlyCalendar date={date} sessions={planned} onDate={next => change({ date: next })}/><DaySchedule stagger={date === firstDate} date={date} sessions={visibleDaily} status={status} {...actions}/></div>}
        {!loading && !calendarError && courses.length > 0 && <p className="border-t border-sky-100 px-3 py-3 text-xs text-slate-500 sm:px-4">Open places change a recurring weekly placement.</p>}
      </section>

    </div>
    {changingSession && <SessionDateChangeDialog session={changingSession} onClose={() => setChangingSession(null)} onSaved={() => refreshSession(changingSession)}/>}
  </InstructorShell>
}


function PlannerSkeleton({ view, date }: { view: InstructorCalendarView; date: string }) {
  const month = calendarRange('month', date)
  const monthCells = calendarDates(month.start, month.end).length
  return (
    <div className={view === 'month' ? 'grid items-start lg:grid-cols-2' : undefined}>
      {view === 'month' && <LoadingSkeleton label="Loading month" className="p-3">
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: monthCells }, (_, index) => <div key={index} className="h-12 rounded-lg bg-aqua-mist sm:h-16" />)}
        </div>
      </LoadingSkeleton>}
      {view === 'week' && <LoadingSkeleton label="Loading week" className="hidden p-3 md:block">
        <div className="grid gap-2">
          {Array.from({ length: 7 }, (_, index) => <div key={index} className="h-12 rounded-lg bg-aqua-mist" />)}
        </div>
      </LoadingSkeleton>}
      <LoadingSkeleton label="Loading Sessions" className={view === 'week' ? 'p-3 md:hidden' : 'p-3'}>
        <div className="grid gap-2">
          {['morning', 'afternoon', 'evening'].map(band => (
            <div key={band} className="rounded-xl bg-slate-50 p-2">
              <div className="mb-2 h-5 w-24 rounded-lg bg-aqua-mist" />
              <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2 sm:grid-cols-[5.5rem_minmax(0,1fr)]">
                <div className="h-14 rounded-lg bg-aqua-mist-strong" />
                <div className="h-14 rounded-lg bg-aqua-mist" />
              </div>
            </div>
          ))}
        </div>
      </LoadingSkeleton>
    </div>
  )
}
