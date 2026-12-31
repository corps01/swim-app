import { useStudentWords } from '../../contexts/useStudentWords'
import { useEffect, useRef, useState } from 'react'
import { ParentShell } from '../../components/navigation/ParentShell'
import { OpenBookingCards } from '../../components/parent/OpenBookingCards'
import { useOpenRequests } from '../../components/parent/openRequests'
import { BookingRow } from '../../components/parent/schedule/BookingRow'
import { OutcomeRow } from '../../components/parent/schedule/OutcomeRow'
import { RequestCard } from '../../components/parent/schedule/RequestCard'
import { SessionList } from '../../components/parent/schedule/SessionList'
import { AlertMessage, EmptyState, Field, MaterialIcon, SectionCard } from '../../components/ui'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { WorkspaceTabs } from '../../components/ui/WorkspaceTabs'
import { controlClass } from '../../components/ui/styles'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { useLoaded } from '../../hooks/useLoaded'
import { fetchClosedBookings, fetchOpenBookings, watchBookings } from '../../lib/api/bookingRequests'
import { cancelCourseBooking, fetchMyCourseBookings, type ParentCourseBooking } from '../../lib/api/courseWaitlist'
import { fetchFamilySessions, fetchMyScheduleRequests, fetchSessionOutcomes } from '../../lib/api/schedule'
import { fetchParentSwimmers } from '../../lib/api/swimmers'
import { PARENT_BOOKINGS_PATH, PARENT_COURSES_PATH, PARENT_PAYMENTS_PATH, PARENT_WAITLIST_PATH, parentEnrollPath, parentSchedulePath, parentSwimmerCoursePath } from '../../lib/appNavigation'
import { parentEnrollmentTimeLabel, tidyScheduleDays } from '../../lib/courseSchedule'
import { parentBookingsPath, parseBookings, scheduleError, type BookingsView } from '../../lib/familySchedule'
import { shiftCalendarDate } from '../../lib/instructorCalendar'
import { instantLabel } from '../../lib/scheduleText'
import { formatDeviceCalendarDateKey } from '../../lib/timeZone/calendar'
import { refreshSessionAlarms } from '../../services/sessionAlarmSchedule'

const views: { id: BookingsView; label: string }[] = [{ id: 'upcoming', label: 'Upcoming' }, { id: 'requests', label: 'Requests' }, { id: 'courses', label: 'Courses' }, { id: 'history', label: 'History' }]
const ended = (row: ParentCourseBooking) => row.enrollment_status === 'inactive' || row.course_status === 'completed' || row.course_status === 'cancelled'

function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  return <div className="grid justify-items-start gap-2"><AlertMessage>{scheduleError(error)}</AlertMessage><Button variant="secondary" onClick={retry}>Try again</Button></div>
}

export function ParentBookingsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const words = useStudentWords()
  const { user } = useAuth()
  const { goBack, search, replace } = useAppPath()
  const query = parseBookings(search), { view, childId, courseId, weeks } = query
  const id = user?.id ?? null, on = (wanted: BookingsView) => view === wanted ? id : null
  const today = formatDeviceCalendarDateKey(), until = shiftCalendarDate(today, weeks * 7)
  const students = useLoaded(id, () => fetchParentSwimmers(id!))
  const sessions = useLoaded(on('upcoming') && [id, today, weeks].join(), () => fetchFamilySessions(shiftCalendarDate(today, -1), until), true)
  const requests = useLoaded(on('requests'), async () => {
    const [changes, bookings, closed] = await Promise.all([fetchMyScheduleRequests(), fetchOpenBookings(id!), fetchClosedBookings(id!)])
    return { changes, bookings, closed }
  }, true)
  const bookings = useLoaded(on('courses'), fetchMyCourseBookings)
  const outcomes = useLoaded(on('history'), () => fetchSessionOutcomes(), true)
  const offers = useOpenRequests(on('requests') ?? undefined, requests.data)?.filter(row => row.kind === 'offer' && (!childId || row.children.includes(childId))) ?? []
  const reloadRequests = requests.reload
  useEffect(() => { if (id && view === 'requests') return watchBookings(id, false, reloadRequests) }, [id, view, reloadRequests])

  // The filters and the first results appear together, so the filters never push the results down.
  const current = { upcoming: sessions, requests, courses: bookings, history: outcomes }[view]
  const [opened, setOpened] = useState(false)
  if (!opened && (students.data || students.error) && (current.data || current.error)) setOpened(true)

  const kids = students.data ?? []
  const courses = new Map(kids.flatMap(kid => kid.enrollments).flatMap(row => row.courseId ? [[row.courseId, row.courseName ?? 'Course'] as const] : []))
  const shows = (child: string | null, course?: string) => (!childId || child === childId) && (!courseId || !course || course === courseId)
  const go = (next: Partial<typeof query>) => replace(parentBookingsPath({ view, childId, courseId, ...next }))

  const upcoming = () => {
    if (sessions.error && !sessions.data) return <LoadError error={sessions.error} retry={sessions.reload} />
    if (!sessions.data) return <SkeletonRows label="Loading Sessions" />
    const rows = sessions.data.filter(row => shows(row.child_id, row.class_id) && new Date(row.ends_at).getTime() > Date.now())
    return <>
      {rows.length ? <SessionList sessions={rows} onNavigate={onNavigate} /> : <EmptyState icon="event_available" title={`No Sessions in the next ${weeks} weeks`} description="Book a time, or find a course to join."
        action={<Button variant="secondary" onClick={() => onNavigate(parentEnrollPath({ from: PARENT_BOOKINGS_PATH }))}>Find a course</Button>} />}
      {weeks < 28 && <Button variant="secondary" className="self-start" disabled={sessions.loading} onClick={() => go({ weeks: weeks + 4 })}>Show 4 more weeks</Button>}
    </>
  }

  const requestList = () => {
    if (requests.error && !requests.data) return <LoadError error={requests.error} retry={requests.reload} />
    if (!requests.data) return <SkeletonRows label="Loading requests" />
    const changes = requests.data.changes.filter(row => row.items.some(item => shows(item.child, item.class)))
    const grouped = new Set(requests.data.changes.filter(row => row.status === 'pending').flatMap(row => row.items.map(item => item.booking_id)))
    // A weekly request also has a booking for checkout. Show it once until there is something to pay.
    const open = requests.data.bookings.filter(row => !grouped.has(row.id) && shows(row.swimmer_id))
    // A request that was declined or withdrawn already says so below. One that was approved does not say when its booking ended.
    const answeredIds = new Set(requests.data.changes.filter(row => row.status !== 'approved').flatMap(row => row.items.map(item => item.booking_id)))
    const closed = requests.data.closed.filter(row => !answeredIds.has(row.id) && shows(row.swimmer_id))
    const sent = changes.find(row => row.id === query.request)
    const waiting = changes.filter(row => row.status === 'pending' && row !== sent), answered = changes.filter(row => row.status !== 'pending' && row !== sent)
    const changed = () => { requests.reload(); if (id) void refreshSessionAlarms(id).catch(() => undefined) }
    const list = (rows: typeof changes) => <ul className="flat-list">{rows.map(row => <li key={row.id}><RequestCard request={row} onChanged={changed} /></li>)}</ul>
    return <>
      {sent && <section className="grid gap-4 rounded-2xl bg-surface-container-low p-card-padding" aria-label="Latest request">
        {sent.status === 'pending' && <p role="status" className="flex items-center gap-2 font-semibold"><MaterialIcon name="check_circle" size={20} className="text-emerald-700" />Request sent to {sent.instructor}</p>}
        <RequestCard request={sent} onChanged={changed} /></section>}
      {open.length > 0 && <SectionCard title="Weekly bookings"><ul className="flat-list">{open.map(row => <li key={row.id}><BookingRow row={row} onNavigate={onNavigate} onChanged={changed} /></li>)}</ul></SectionCard>}
      <OpenBookingCards rows={offers} onNavigate={onNavigate} />
      {waiting.length > 0 && <SectionCard title="Waiting for approval">{list(waiting)}</SectionCard>}
      {answered.length > 0 && <SectionCard title="Answered">{list(answered)}</SectionCard>}
      {closed.length > 0 && <SectionCard title="Closed bookings"><ul className="flat-list">{closed.map(row => <li key={row.id}><BookingRow row={row} onNavigate={onNavigate} onChanged={changed} /></li>)}</ul></SectionCard>}
      {!sent && !open.length && !changes.length && !closed.length && !offers.length && <EmptyState icon="inbox" title="No requests" description="Requests for new times and changes appear here." />}
      <Button variant="ghost" className="-ml-3 self-start" onClick={() => onNavigate(PARENT_WAITLIST_PATH)}>My waitlists</Button>
    </>
  }

  const history = () => {
    if (outcomes.error && !outcomes.data) return <LoadError error={outcomes.error} retry={outcomes.reload} />
    if (!outcomes.data) return <SkeletonRows label="Loading history" />
    const rows = outcomes.data.filter(row => shows(row.child_id, row.class_id))
    return rows.length ? <ul className="flat-list">{rows.map(row => <li key={row.id}><OutcomeRow outcome={row} /></li>)}</ul>
      : <EmptyState icon="history" title="No cancelled or missed Sessions" />
  }

  return (
    <ParentShell activePath={PARENT_COURSES_PATH} onNavigate={onNavigate} screenTitle="My bookings" onBack={() => goBack(PARENT_COURSES_PATH)}>
      <div className="flex flex-col gap-5 pb-10 pt-5">
        <Button className="w-full sm:w-auto sm:self-start" leadingIcon={<MaterialIcon name="add" size={18} />} onClick={() => onNavigate(parentSchedulePath({ childId, courseId, kind: 'one_time' }))}>Book Sessions</Button>
        <WorkspaceTabs id="bookings" label="My bookings" items={views} active={view} className="grid-cols-4" onSelect={next => go({ view: next })} />
        {!opened ? <div id="bookings-panel" role="tabpanel" aria-labelledby={`bookings-${view}`}><SkeletonRows label="Loading bookings" /></div> : <>
        {(kids.length > 1 || courses.size > 1) && <div className="grid grid-cols-2 gap-3 sm:max-w-lg">
          {kids.length > 1 && <Field id="bookings-student" label={words.One}><select id="bookings-student" className={controlClass} value={childId ?? ''} onChange={event => go({ weeks, childId: event.target.value || undefined })}>
            <option value="">All {words.many}</option>{kids.map(kid => <option key={kid.id} value={kid.id}>{kid.firstName}</option>)}</select></Field>}
          {courses.size > 1 && <Field id="bookings-course" label="Course"><select id="bookings-course" className={controlClass} value={courseId ?? ''} onChange={event => go({ weeks, courseId: event.target.value || undefined })}>
            <option value="">All courses</option>{[...courses].map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></Field>}
        </div>}
        <div id="bookings-panel" role="tabpanel" aria-labelledby={`bookings-${view}`} className="flex min-w-0 flex-col gap-5">
          {view === 'upcoming' ? upcoming() : view === 'requests' ? requestList() : view === 'history' ? history()
            : bookings.error && !bookings.data ? <LoadError error={bookings.error} retry={bookings.reload} /> : !bookings.data ? <SkeletonRows label="Loading courses" />
              : <CourseBookings rows={bookings.data.filter(row => shows(row.child_id, row.class_id))} onNavigate={onNavigate} onChanged={bookings.reload}
                enrollment={row => kids.find(kid => kid.id === row.child_id)?.enrollments.find(item => item.courseId === row.class_id && item.status !== 'inactive')} />}
        </div>
        </>}
      </div>
    </ParentShell>
  )
}

function CourseBookings({ rows, enrollment, onNavigate, onChanged }: {
  rows: ParentCourseBooking[]
  enrollment: (row: ParentCourseBooking) => Awaited<ReturnType<typeof fetchParentSwimmers>>[number]['enrollments'][number] | undefined
  onNavigate: (path: string) => void
  onChanged: () => void
}) {
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const { user } = useAuth()
  async function cancel(row: ParentCourseBooking) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await cancelCourseBooking(row.class_id, row.child_id)
      setConfirm('')
      onChanged()
      if (user) void refreshSessionAlarms(user.id).catch(() => undefined)
    } catch (err) {
      setError(/cutoff/i.test(String(err)) ? `It’s too late to leave the course before the next Session. Contact ${row.instructor_name}, or try again after that Session.` : scheduleError(err))
    }
    lock.current = false
    setBusy(false)
  }
  const current = rows.filter(row => !ended(row)), past = rows.filter(ended)
  return <>
    {current.length === 0 ? <EmptyState title="No enrolled courses yet" description="Courses you join appear here." icon="event_available"
      action={<Button onClick={() => onNavigate(parentEnrollPath({ from: PARENT_BOOKINGS_PATH }))}>Find a course</Button>} />
      : <ul className="flat-list">{current.map(row => {
        const place = enrollment(row), single = place?.datedOnly, open = confirm === row.enrollment_id
        return <li key={row.enrollment_id} className="grid gap-3">
          <div className="grid gap-1 text-sm">
            <h2 className="text-base font-bold">{row.course_name}</h2>
            <p className="text-on-surface-variant">{row.child_name} with {row.instructor_name}</p>
            <p>{place ? parentEnrollmentTimeLabel(place) : tidyScheduleDays(row.schedule_details) || 'Schedule to be confirmed'} · {row.location || 'Location to be confirmed'}</p>
            <p className="font-semibold">{row.next_session ? `Next Session ${instantLabel(row.next_session, row.timezone ?? 'UTC')}` : 'No upcoming Session'}</p>
          </div>
          {open ? <div className="grid gap-3 rounded-xl bg-slate-100 p-3 text-sm">
            <p>This removes {row.child_name} from the whole course and every upcoming Session. Payments aren’t refunded automatically, so ask your instructor about a refund.</p>
            {error && <AlertMessage>{error}</AlertMessage>}
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" disabled={busy} onClick={() => { setConfirm(''); setError('') }}>Keep my place</Button>
              <Button className="!bg-red-600 hover:!bg-red-700" disabled={busy} onClick={() => void cancel(row)}>{busy ? 'Cancelling…' : 'Cancel enrollment'}</Button>
            </div>
          </div> : <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => onNavigate(parentSwimmerCoursePath(row.child_id, row.class_id, { from: PARENT_BOOKINGS_PATH }))}>View course</Button>
            <Button variant="secondary" size="sm" onClick={() => onNavigate(parentSchedulePath({ childId: row.child_id, courseId: row.class_id, kind: 'one_time' }))}>Book a time</Button>
            {!single && <Button variant="ghost" size="sm" className="text-error" onClick={() => { setError(''); setConfirm(row.enrollment_id) }}>Cancel enrollment</Button>}
          </div>}
        </li>
      })}</ul>}
    {past.length > 0 && <SectionCard title="Past or cancelled">
      <ul className="flat-list text-sm">{past.map(row => <li key={row.enrollment_id}>
        <p className="font-semibold">{row.course_name}</p>
        <p className="text-on-surface-variant">{row.child_name} · {row.course_status === 'cancelled' ? 'Course cancelled' : 'Enrollment ended'}</p>
      </li>)}</ul>
    </SectionCard>}
    <Button variant="ghost" className="-ml-3 self-start" onClick={() => onNavigate(PARENT_PAYMENTS_PATH)}>Receipts and past requests</Button>
  </>
}
