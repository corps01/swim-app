import { useStudentWords } from '../../contexts/useStudentWords'
import { BusinessGlance } from '../../components/instructor/BusinessGlance'
import { ProgressQueueCount } from '../../components/instructor/ProgressQueueCount'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { InstructorAgendaHeroCard } from '../../components/instructor/InstructorAgendaHeroCard'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { CalendarViewPicker, MonthlyCalendar, WeeklyCalendar } from '../../components/instructor/calendar/CalendarViews'
import { CalendarDayStrip, CalendarPrimaryAction, CalendarStatusBar, DaySchedule, type CalendarStatusProps } from '../../components/instructor/calendar/DaySchedule'
import { SessionDateChangeDialog } from '../../components/instructor/calendar/SessionDateChangeDialog'
import { cn } from '../../lib/cn'
import { AlertMessage, EmptyState, MaterialIcon, Popup } from '../../components/ui'
import { useInstructorRequests } from '../../components/instructor/calendar/useInstructorRequests'
import { WeekAtAGlance } from '../../components/instructor/WeekAtAGlance'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { fetchInstructorAgenda, type InstructorAgenda } from '../../lib/api/agenda'
import { fetchInstructorCalendar, fetchInstructorReminderStatus, fetchLocationNames } from '../../lib/api/instructorCalendar'
import { fetchSessionCompletions, sessionId, type SessionCompletion } from '../../lib/api/sessionCompletion'
import { instructorCalendarPath, instructorCourseDetailPath, instructorRequestsPath, instructorScheduleChangePath, instructorSubmissionPath } from '../../lib/appNavigation'
import { requestLine } from '../../lib/instructorRequests'
import { exactRosterPath } from '../../lib/sessionRoster'
import { calendarDateLabel, calendarDates, calendarRange, calendarSessionReadiness, isAssignableCalendarSession, shiftCalendarDate, shiftCalendarMonth, type CalendarSession, type InstructorCalendarView } from '../../lib/instructorCalendar'
import { useCalendarQuery } from '../../hooks/useCalendarQuery'
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton'
import { formatDeviceCalendarDateKey, isCalendarDateKey } from '../../lib/timeZone/calendar'
import { useDeviceTimeZone } from '../../lib/timeZone/device'

interface InstructorAgendaPageProps { onNavigate: (path: string) => void; onNewCourse: () => void }

export function InstructorAgendaPage({ onNavigate, onNewCourse }: InstructorAgendaPageProps) {
  const words = useStudentWords()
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
  const instructorId = user?.id ?? ''
  const loadCalendar = useCallback(() => fetchInstructorCalendar(instructorId, start, end), [instructorId, start, end])
  const loadCompletions = useCallback(() => fetchSessionCompletions(date, date).then(rows => new Map(rows.map(row => [sessionId(row), row]))), [date])
  const loadLocations = useCallback(() => fetchLocationNames(instructorId), [instructorId])
  const loadReminders = useCallback(() => fetchInstructorReminderStatus(date), [date])
  const calendar = useCalendarQuery(user?.id ? rangeKey : '', loadCalendar)
  // The wide week shows readiness on every booked day. Everything else needs only the selected day.
  const [wide] = useState(() => window.matchMedia('(min-width: 768px)').matches)
  const agendaKey = view !== 'week' || !wide ? date
    : !calendar.data ? '' : [...new Set([date, ...calendar.data.sessions.filter(s => s.childIds.length && !s.cancelled).map(s => s.date)])].sort().join(',')
  const loadAgenda = useCallback(() => Promise.all(agendaKey.split(',').map(fetchInstructorAgenda)).then(days => new Map(days.map(day => [day.date, day]))), [agendaKey])
  const agenda = useCalendarQuery(user?.id ? agendaKey : '', loadAgenda)
  const reminders = useCalendarQuery(user?.id ? date : '', loadReminders)
  const completions = useCalendarQuery(user?.id ? date : '', loadCompletions)
  const [saved, setSaved] = useState<Record<string, SessionCompletion>>({})
  const [weekSettled, setWeekSettled] = useState(false)
  const completionById = useMemo(() => completions.data ? new Map([...completions.data, ...Object.entries(saved)]) : null, [completions.data, saved])
  const savedLocations = useCalendarQuery(instructorId, loadLocations)
  const requests = useInstructorRequests(instructorId)
  const loading = calendar.loading, checking = agenda.loading || loading
  const calendarError = calendar.error, agendaError = agenda.error
  const courses = calendar.data?.courses ?? calendar.lastData?.courses ?? []
  const all = calendar.data?.sessions ?? []
  const unassigned = (calendar.data?.unassigned ?? calendar.lastData?.unassigned ?? []).filter(row => !courseId || row.courseId === courseId)

  useEffect(() => {
    if (rawDate !== date || (rawView && !['day', 'week', 'month'].includes(rawView))) replace(currentPath)
  }, [rawDate, rawView, date, currentPath, replace])

  function refreshSchedule() {
    setChangingSession(null)
    for (const query of [calendar, agenda, reminders]) query.invalidate(() => true)
  }

  const scoped = all.filter(s => (!courseId || s.courseId === courseId) && (!location || s.locationId === location || s.location === location))
  const daily = scoped.filter(s => s.date === date)
  const assigned = daily.filter(s => s.childIds.length > 0)
  const visibleDaily = availableOnly && view !== 'day' ? daily.filter(s => isAssignableCalendarSession(s)) : daily
  const planned = availableOnly ? scoped.filter(s => isAssignableCalendarSession(s)) : scoped
  const agendas = agenda.data ?? new Map<string, InstructorAgenda>(), knownAgenda = agendas.get(date) ?? null
  const scopedReminders = reminders.data?.filter(r => daily.some(s => s.courseId === r.courseId && s.childIds.includes(r.childId))) ?? []
  const readiness = daily.filter(s => !s.cancelled && s.childIds.length > 0).map(s => calendarSessionReadiness(s, knownAgenda))
  const alertCount = readiness.flatMap(r => r.students.filter(s => (r.due && (s.budsMissing || s.hasHealthAlert)) || s.waiverMissing)).length
  const statsKnown = !checking && !agendaError && !calendarError && readiness.every(r => r.known)
  const change = (patch: Partial<{ date: string; view: InstructorCalendarView; courseId: string; location: string; availableOnly: boolean }>) => navigate(instructorCalendarPath({ date, view, courseId, location, availableOnly, ...patch }))
  const base = (s: CalendarSession) => ({ courseId: s.courseId, session: { date: s.baseDate, start: s.baseStart }, returnTo: currentPath })
  const onOpen = (s: CalendarSession) => onNavigate(exactRosterPath(s.source, currentPath))
  const onAssign = (s: CalendarSession) => onNavigate(instructorScheduleChangePath({ mode: 'book', ...base(s) }))
  const onMove = (s: CalendarSession, to?: { date: string; start: string }) => onNavigate(instructorScheduleChangePath({ mode: 'session', ...base(s), to }))
  // Saved places by id, plus any Course that only has a written location.
  const locations = new Map((savedLocations.data ?? []).map(place => [place.id, place.name]))
  for (const s of all) if (s.locationId) locations.set(s.locationId, s.location)
  const names = new Set(locations.values())
  for (const name of [...all.map(s => s.location), ...courses.map(c => c.location?.trim() || 'Location not set')]) if (!names.has(name)) { names.add(name); locations.set(name, name) }
  const locationOptions = [...locations].sort((a, b) => a[1].localeCompare(b[1]))
  const locationName = locations.get(location) ?? location
  // Cards rise on arrival only; flicking between days stays instant.
  const [firstDate] = useState(date), [now] = useState(() => Date.now())
  const shift = (direction: number) => change({ date: view === 'month' ? shiftCalendarMonth(date, direction) : shiftCalendarDate(date, direction * (view === 'week' ? 7 : 1)) })
  const retryStatus = () => reminders.invalidate(key => key === date)
  const retryAgenda = () => agenda.invalidate(key => key === agendaKey)
  const status: CalendarStatusProps = {
    agenda: knownAgenda, checking, agendaError: agendaError ?? null,
    reminders: scopedReminders, remindersLoading: reminders.loading,
    reminderError: reminders.error ?? null, onRetry: retryStatus, onRetryAgenda: retryAgenda,
    requests: requests.rows, completions: completionById, onCompletion: completion => setSaved(current => ({ ...current, [sessionId(completion)]: completion })),
  }
  const actions = {
    onOpen, onAssign, onMove: (session: CalendarSession) => onMove(session),
    onChangeDay: (session: CalendarSession) => setChangingSession(session),
    onMoveStudent: (childId: string, session: CalendarSession) => onNavigate(instructorScheduleChangePath({ mode: 'student', childId, ...base(session) })),
    onReview: (id: string, session: CalendarSession) => onNavigate(instructorSubmissionPath(id, { from: 'deck', courseId: session.courseId, date: session.date, returnTo: currentPath })),
  }

  return <InstructorShell activeTab="agenda" onNavigate={onNavigate} instructorName={user?.fullName ?? 'Instructor'} screenTitle="Calendar" wideContent>
    <div className="space-y-4 px-margin-screen pb-6 pt-5">
      <InstructorAgendaHeroCard compact instructorName={user?.fullName ?? 'Instructor'} timeZone={deviceZone}
        sessions={knownAgenda?.sessions ?? []} loading={loading || !statsKnown}
        facilityLabel={locationName || (locationOptions.length === 1 ? locationOptions[0][1] : 'Your schedule')}
        dateLabel={calendarDateLabel(date, { weekday: 'long', month: 'short', day: 'numeric' })}
        metrics={{ sessionCount: assigned.filter(s => !s.cancelled).length, swimmerCount: new Set(daily.filter(s => !s.cancelled).flatMap(s => s.childIds)).size, safetyFlags: alertCount }}/>
      <ProgressQueueCount />
      <section aria-label="Instructor calendar">
        <div>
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
            {locationOptions.length > 1 || location ? <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-slate-600">Location<select value={location} onChange={e => change({ location: e.target.value })} className="min-h-11 min-w-0 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"><option value="">All locations</option>{location && !locations.has(location) && <option value={location}>{location}</option>}{locationOptions.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label> : <div className="flex items-end gap-2 pb-2 text-xs text-slate-500"><MaterialIcon name="location_on" size={16}/>{locationOptions[0]?.[1] || 'Course locations'}</div>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            {view !== 'day' && <label className="flex min-h-11 items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={availableOnly} onChange={e => change({ availableOnly: e.target.checked })} className="size-4 accent-sky-800"/>Open places only</label>}
          </div>

                  <Button onClick={close}>Done</Button>
                </div>}
              </Popup>
              <button type="button" onClick={() => onNavigate(instructorRequestsPath())} aria-label={requests.rows.length ? `Requests, ${requests.rows.length} to review` : 'Requests'} title="Requests" className="relative grid size-11 shrink-0 place-items-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"><MaterialIcon name="inbox" size={20}/>{requests.rows.length > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold text-white">{requests.rows.length}</span>}</button>
            <CalendarPrimaryAction sessions={daily} {...status} actions={actions}/>
            </div>
          </div>
        </div>
        <div className={view === 'month' ? 'hidden' : view === 'week' ? 'md:hidden' : undefined}>
          <CalendarDayStrip date={date} sessions={scoped} loading={loading || Boolean(calendarError)} onDate={next => change({ date: next, view: 'day' })}/>
        </div>
        {completions.error && assigned.some(s => Date.parse(s.source.ends_at) <= now) && <div className="flex flex-wrap items-center gap-2 py-2"><AlertMessage>Session completion could not load. {completions.error}</AlertMessage><Button variant="secondary" onClick={() => completions.invalidate(key => key === date)}>Retry completion</Button></div>}
        {loading ? <PlannerSkeleton view={view} date={date} /> : calendarError ? <div className="space-y-2 py-5"><AlertMessage>{calendarError}</AlertMessage><Button variant="secondary" onClick={() => calendar.invalidate(key => key === rangeKey)}>Retry calendar</Button></div> : !courses.length ? <div className="py-5"><EmptyState title="Create your first Course" description="Add a schedule to see Sessions, daily check-ins and available places here." action={<Button onClick={onNewCourse}>Create Course</Button>}/></div> : view === 'day' ? <>
          <DaySchedule stagger={date === firstDate} date={date} sessions={daily} status={status} showHeading={false} {...actions}/>
        </> : view === 'week' ? <>
          <div className="hidden md:block"><CalendarStatusBar sessions={daily} {...status}/></div>
          <WeeklyCalendar sessions={planned} date={date} onDate={next => change({ date: next })} status={status} agendas={agendas} onOpen={onOpen} onAssign={onAssign} onMove={onMove} onChangeDay={actions.onChangeDay} availableOnly={availableOnly}/>
          <div className="pt-2 md:hidden"><WeekAtAGlance date={date} courseId={courseId || undefined} locationId={location || undefined} returnTo={currentPath} onSettled={setWeekSettled}/></div>
        </> : <div className="grid items-start gap-4 lg:grid-cols-2 lg:gap-0"><MonthlyCalendar date={date} sessions={planned} requests={requests.rows} onDate={next => change({ date: next })}/><DaySchedule stagger={date === firstDate} date={date} sessions={visibleDaily} status={status} {...actions}/></div>}
        {!loading && (unassigned.length > 0 || requests.error || requests.rows.length > 0) && (
          <div className={cn('loaded-content grid gap-4 pt-4', view === 'week' && courses.length > 0 && !calendarError && !weekSettled && 'max-md:hidden')}>
            {unassigned.length > 0 && <section aria-label={`${words.Many} without a weekly time`} className="rounded-2xl bg-surface-container-low p-card-padding">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><MaterialIcon name="pending_actions" size={20} className="text-amber-700"/>{words.Many} without a weekly time</h2>
              <p className="mt-1 text-sm text-slate-600">They stay off your roster until you choose one.</p>
              <ul className="mt-3 grid gap-2">{unassigned.map(row => <li key={row.courseId} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 text-sm text-slate-900"><strong>{courses.find(c => c.id === row.courseId)?.name}</strong> · {words.count(row.count)}</span>
                <Button size="sm" variant="secondary" onClick={() => onNavigate(instructorCourseDetailPath(row.courseId, { tab: 'schedule', from: 'deck', returnTo: currentPath }))}>Choose a time</Button>
              </li>)}</ul>
            </section>}
            {(requests.error || requests.rows.length > 0) && <section id="incoming-bookings" aria-label="Requests" className="min-w-0 scroll-mt-24 rounded-2xl bg-surface-container-low p-card-padding">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><MaterialIcon name="mark_email_unread" size={20} className="text-amber-700"/>Requests to review</h2>
              {requests.error && <div className="mt-2 flex flex-wrap items-center gap-2"><AlertMessage>{requests.error}</AlertMessage><Button variant="secondary" onClick={requests.refresh}>Retry requests</Button></div>}
              <ul className="mt-2 divide-y divide-slate-200">{requests.rows.slice(0, 3).map(row => <li key={row.id} className="flex items-center justify-between gap-3 py-1">
                <span className="min-w-0 break-words text-sm text-slate-900">{requestLine(row)}</span>
                <Button size="sm" variant="ghost" className="shrink-0" aria-label={`Review ${requestLine(row)}`} onClick={() => onNavigate(instructorRequestsPath({ request: row.id }))}>Review</Button>
              </li>)}</ul>
              {requests.rows.length > 3 && <Button size="sm" variant="secondary" className="mt-2" onClick={() => onNavigate(instructorRequestsPath())}>Review all {requests.rows.length} requests</Button>}
            </section>}
          </div>
        )}
      </section>
      {view === 'day' && !loading && <BusinessGlance />}
    </div>
    {changingSession && <SessionDateChangeDialog session={changingSession} onClose={() => setChangingSession(null)} onSaved={refreshSchedule}/>}
  </InstructorShell>
}


function PlannerSkeleton({ view, date }: { view: InstructorCalendarView; date: string }) {
  const month = calendarRange('month', date)
  const monthCells = calendarDates(month.start, month.end).length
  return (
    <div className={view === 'month' ? 'grid items-start lg:grid-cols-2' : undefined}>
      {view === 'month' && <LoadingSkeleton label="Loading month" className="py-3">
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: monthCells }, (_, index) => <div key={index} className="h-12 rounded-lg bg-aqua-mist sm:h-16" />)}
        </div>
      </LoadingSkeleton>}
      {view === 'week' && <LoadingSkeleton label="Loading week" className="hidden py-3 md:block">
        <div className="grid gap-2">
          {Array.from({ length: 7 }, (_, index) => <div key={index} className="h-12 rounded-lg bg-aqua-mist" />)}
        </div>
      </LoadingSkeleton>}
      <LoadingSkeleton label="Loading Sessions" className={view === 'week' ? 'py-3 md:hidden' : 'py-3'}>
        <div className="grid gap-2">
          {['morning', 'afternoon', 'evening'].map(band => (
            <div key={band} className="py-2">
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
