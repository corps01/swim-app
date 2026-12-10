import { ActionButton as Button } from '../../components/ui/ActionButton'
import { useEffect, useState } from 'react'
import { InstructorAgendaHeroCard } from '../../components/instructor/InstructorAgendaHeroCard'
import { InstructorDailyPromptBanner } from '../../components/instructor/InstructorDailyPromptBanner'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { CalendarViewPicker, MonthlyCalendar, WeeklyCalendar } from '../../components/instructor/calendar/CalendarViews'
import { CalendarDayStrip, CalendarPrimaryAction, CalendarStatusBar, DaySchedule, type CalendarStatusProps } from '../../components/instructor/calendar/DaySchedule'
import { AlertMessage, Disclosure, EmptyState, MaterialIcon } from '../../components/ui'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { fetchInstructorAgenda } from '../../lib/api/agenda'
import { fetchInstructorCalendar, fetchInstructorReminderStatus } from '../../lib/api/instructorCalendar'
import { instructorCalendarPath, instructorCourseDetailPath, instructorSessionPath, instructorSubmissionPath, instructorTimeSlotPath } from '../../lib/appNavigation'
import { calendarDateLabel, calendarRange, calendarSessionReadiness, isAssignableCalendarSession, shiftCalendarDate, shiftCalendarMonth, type CalendarSession, type InstructorCalendarView } from '../../lib/instructorCalendar'
import { formatAppError } from '../../lib/errors'
import { formatDeviceCalendarDateKey, isCalendarDateKey } from '../../lib/timeZone/calendar'
import { useDeviceTimeZone } from '../../lib/timeZone/device'

interface InstructorAgendaPageProps { onNavigate: (path: string) => void; onNewCourse: () => void }

export function InstructorAgendaPage({ onNavigate, onNewCourse }: InstructorAgendaPageProps) {
  const { search, navigate, replace } = useAppPath(), { user } = useAuth()
  const deviceZone = useDeviceTimeZone(), today = formatDeviceCalendarDateKey()
  const params = new URLSearchParams(search), rawDate = params.get('date'), rawView = params.get('view')
  const date = isCalendarDateKey(rawDate) ? rawDate : today
  const view: InstructorCalendarView = rawView === 'week' || rawView === 'month' ? rawView : 'day'
  const courseId = params.get('course') ?? '', location = params.get('location') ?? '', availableOnly = params.get('available') === '1'
  const currentPath = instructorCalendarPath({ date, view, courseId, location, availableOnly })
  const { start, end } = calendarRange(view, date), rangeKey = `${user?.id}:${start}:${end}`
  const [revision, setRevision] = useState(0)
  const [calendar, setCalendar] = useState<Awaited<ReturnType<typeof fetchInstructorCalendar>> | null>(null)
  const [calendarKey, setCalendarKey] = useState(''), [calendarError, setCalendarError] = useState<string | null>(null)
  const [agenda, setAgenda] = useState<Awaited<ReturnType<typeof fetchInstructorAgenda>> | null>(null)
  const [agendaKey, setAgendaKey] = useState(''), [agendaError, setAgendaError] = useState<string | null>(null)
  const [reminders, setReminders] = useState<Awaited<ReturnType<typeof fetchInstructorReminderStatus>>>([])
  const [reminderKey, setReminderKey] = useState(''), [reminderError, setReminderError] = useState<string | null>(null)
  const dayKey = `${user?.id}:${date}`
  const refresh = () => { setCalendarKey(''); setAgendaKey(''); setReminderKey(''); setRevision(value => value + 1) }

  useEffect(() => {
    if (rawDate !== date || (rawView && !['day', 'week', 'month'].includes(rawView))) replace(currentPath)
  }, [rawDate, rawView, date, currentPath, replace])
  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    void fetchInstructorCalendar(user.id, start, end).then(data => { if (!cancelled) { setCalendar(data); setCalendarError(null); setCalendarKey(rangeKey) } }).catch(error => { if (!cancelled) { setCalendar(null); setCalendarError(formatAppError(error)); setCalendarKey(rangeKey) } })
    return () => { cancelled = true }
  }, [user?.id, start, end, rangeKey, revision])
  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    void fetchInstructorAgenda(date).then(data => { if (!cancelled) { setAgenda(data); setAgendaError(null); setAgendaKey(dayKey) } }).catch(error => { if (!cancelled) { setAgenda(null); setAgendaError(formatAppError(error)); setAgendaKey(dayKey) } })
    return () => { cancelled = true }
  }, [user?.id, date, dayKey, revision])
  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    void fetchInstructorReminderStatus(date).then(data => { if (!cancelled) { setReminders(data); setReminderError(null); setReminderKey(dayKey) } }).catch(error => { if (!cancelled) { setReminders([]); setReminderError(formatAppError(error)); setReminderKey(dayKey) } })
    return () => { cancelled = true }
  }, [user?.id, date, dayKey, revision])

  const loading = calendarKey !== rangeKey, checking = agendaKey !== dayKey || loading
  const courses = calendarKey === rangeKey ? calendar?.courses ?? [] : []
  const all = calendarKey === rangeKey ? calendar?.sessions ?? [] : []
  const scoped = all.filter(s => (!courseId || s.courseId === courseId) && (!location || s.location === location))
  const daily = scoped.filter(s => s.date === date)
  const assigned = daily.filter(s => s.childIds.length > 0)
  const visibleDaily = availableOnly && view !== 'day' ? daily.filter(s => isAssignableCalendarSession(s)) : daily
  const planned = availableOnly ? scoped.filter(s => isAssignableCalendarSession(s)) : scoped
  const knownAgenda = agendaKey === dayKey && !agendaError ? agenda : null
  const selectedCourseIds = new Set(courses.filter(c => (!courseId || c.id === courseId) && (!location || (c.location?.trim() || 'Location not set') === location)).map(c => c.id))
  const scopedReminders = reminderKey === dayKey ? reminders.filter(r => selectedCourseIds.has(r.courseId)) : []
  const readiness = daily.filter(s => !s.cancelled && s.childIds.length > 0).map(s => calendarSessionReadiness(s, knownAgenda))
  const alertCount = readiness.flatMap(r => r.students.filter(s => (r.due && (s.budsMissing || s.hasHealthAlert)) || s.waiverMissing)).length
  const statsKnown = !checking && !agendaError && !calendarError && readiness.every(r => r.known)
  const change = (patch: Partial<{ date: string; view: InstructorCalendarView; courseId: string; location: string; availableOnly: boolean }>) => navigate(instructorCalendarPath({ date, view, courseId, location, availableOnly, ...patch }))
  const onOpen = (s: CalendarSession) => onNavigate(s.cancelled ? instructorCourseDetailPath(s.courseId, { date: s.date, tab: 'schedule', from: 'deck', returnTo: currentPath }) : instructorSessionPath(s.courseId, s.date, { slotStart: s.recurringStart ? s.start : undefined, from: currentPath }))
  const onAssign = (s: CalendarSession) => onNavigate(instructorTimeSlotPath(s.courseId, s.recurringStart!, { day: s.day, date: s.date, from: currentPath }))
  const locations = [...new Set(courses.map(c => c.location?.trim() || 'Location not set'))].sort()
  const title = view === 'month' ? calendarDateLabel(date, { month: 'long', year: 'numeric' }) : view === 'week' ? `${calendarDateLabel(start, { month: 'short', day: 'numeric' })} – ${calendarDateLabel(end, start.slice(0, 7) === end.slice(0, 7) ? { day: 'numeric' } : { month: 'short', day: 'numeric' })}, ${end.slice(0, 4)}` : calendarDateLabel(date, { weekday: 'short', month: 'short', day: 'numeric' })
  const shift = (direction: number) => change({ date: view === 'month' ? shiftCalendarMonth(date, direction) : shiftCalendarDate(date, direction * (view === 'week' ? 7 : 1)) })
  const status: CalendarStatusProps = {
    agenda: knownAgenda, checking, agendaError: agendaKey === dayKey ? agendaError : null,
    reminders: scopedReminders, remindersLoading: reminderKey !== dayKey,
    reminderError: reminderKey === dayKey ? reminderError : null, onRetry: refresh,
  }
  const actions = {
    onOpen, onAssign,
    onReview: (id: string, session: CalendarSession) => onNavigate(instructorSubmissionPath(id, { from: 'deck', courseId: session.courseId, date: session.date, returnTo: currentPath })),
  }

  return <InstructorShell activeTab="agenda" onNavigate={onNavigate} instructorName={user?.fullName ?? 'Instructor'} screenTitle="Calendar" wideContent>
    <div className="space-y-3 px-1 pb-6 pt-3 min-[350px]:px-3 sm:px-margin-screen">
      <InstructorAgendaHeroCard compact instructorName={user?.fullName ?? 'Instructor'} timeZone={deviceZone}
        sessions={knownAgenda?.sessions ?? []} loading={loading || !statsKnown}
        facilityLabel={location || (locations.length === 1 ? locations[0] : 'Your schedule')}
        dateLabel={calendarDateLabel(date, { weekday: 'long', month: 'short', day: 'numeric' })}
        metrics={{ sessionCount: assigned.filter(s => !s.cancelled).length, swimmerCount: new Set(daily.filter(s => !s.cancelled).flatMap(s => s.childIds)).size, safetyFlags: alertCount }}/>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label="Instructor calendar">
        <div className="border-b border-slate-200 p-2.5 sm:p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {view !== 'day' && <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" className="size-11 shrink-0 p-0" aria-label={`Previous ${view}`} onClick={() => shift(-1)}><MaterialIcon name="chevron_left" size={20}/></Button>
              <h2 className="text-xs font-bold text-slate-900 sm:text-base">{title}</h2>
              <Button variant="secondary" className="size-11 shrink-0 p-0" aria-label={`Next ${view}`} onClick={() => shift(1)}><MaterialIcon name="chevron_right" size={20}/></Button>
              <Button variant="secondary" className="px-2" onClick={() => change({ date: today })}>Today</Button>
            </div>}
            <CalendarViewPicker view={view} onChange={next => change({ view: next })}/>
          <Disclosure iconOnly className="open:w-full" title={`Filters${courseId || location || (availableOnly && view !== 'day') ? ' · active' : ''}`} icon="filter_list" defaultOpen={Boolean(courseId || location || availableOnly)}>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-slate-600">Course<select value={courseId} onChange={e => change({ courseId: e.target.value })} className="min-h-11 min-w-0 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"><option value="">All Courses</option>{courses.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}</select></label>
            {locations.length > 1 || location ? <label className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-slate-600">Location<select value={location} onChange={e => change({ location: e.target.value })} className="min-h-11 min-w-0 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900"><option value="">All locations</option>{locations.map(l => <option key={l}>{l}</option>)}</select></label> : <div className="flex items-end gap-2 pb-2 text-xs text-slate-500"><MaterialIcon name="location_on" size={16}/>{locations[0] || 'Course locations'}</div>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            {view !== 'day' && <label className="flex min-h-11 items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={availableOnly} onChange={e => change({ availableOnly: e.target.checked })} className="size-4 accent-teal-800"/>Available recurring places only</label>}
          </div>
          </Disclosure>
            <CalendarPrimaryAction sessions={daily} {...status} actions={actions}/>
          </div>
        </div>
        {loading ? <p role="status" className="px-5 py-8 text-sm text-slate-500">Loading calendar…</p> : calendarError ? <div className="space-y-2 p-5"><AlertMessage>{calendarError}</AlertMessage><Button variant="secondary" onClick={refresh}>Retry calendar</Button></div> : !courses.length ? <div className="p-5"><EmptyState title="Create your first Course" description="Add a schedule to see Sessions, BUDS and available places here." action={<Button onClick={onNewCourse}>Create Course</Button>}/></div> : view === 'day' ? <>
          <CalendarDayStrip date={date} sessions={scoped} onDate={next => change({ date: next })}
            onNavigateWeek={direction => change({ date: shiftCalendarDate(date, direction * 7) })}
            onToday={() => change({ date: today })}/>
          <DaySchedule date={date} sessions={daily} status={status} showHeading={false} {...actions}/>
        </> : view === 'week' ? <>
          <div className="hidden md:block"><CalendarStatusBar sessions={daily} {...status}/></div>
          <WeeklyCalendar sessions={planned} date={date} onDate={next => change({ date: next })} status={status} onOpen={onOpen} onAssign={onAssign} availableOnly={availableOnly}/>
          <div className="md:hidden"><CalendarDayStrip date={date} sessions={scoped} onDate={next => change({ date: next })}/><DaySchedule date={date} sessions={visibleDaily} status={status} showHeading={false} {...actions}/></div>
        </> : <div className="grid items-start lg:grid-cols-2"><MonthlyCalendar date={date} sessions={planned} onDate={next => change({ date: next })}/><DaySchedule date={date} sessions={visibleDaily} status={status} {...actions}/></div>}
        {!loading && !calendarError && courses.length > 0 && <p className="border-t border-slate-100 px-3 py-2 text-[10px] text-slate-500 sm:px-4">Open places change a recurring weekly placement. Push status records provider acceptance.</p>}
      </section>
      {date === today && view === 'day' && <InstructorDailyPromptBanner dateKey={date} onLogProgress={assigned[0] ? () => onOpen(assigned[0]) : undefined}/>}
    </div>
  </InstructorShell>
}
