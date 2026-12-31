import { useEffect, type MouseEvent } from 'react'
import { PublicPlace } from '../components/locations/PublicPlace'
import { InstructorShell } from '../components/navigation/InstructorShell'
import { ParentShell } from '../components/navigation/ParentShell'
import { AlertMessage, EmptyState, MaterialIcon, StatusBadge, type StatusTone } from '../components/ui'
import { ActionButton } from '../components/ui/ActionButton'
import { ActionLink } from '../components/ui/ActionLink'
import { SkeletonCards } from '../components/ui/LoadingSkeleton'
import { useAppPath } from '../hooks/useAppPath'
import { useAuth } from '../hooks/useAuth'
import { useLoaded } from '../hooks/useLoaded'
import { fetchPublicSession, publicSessionBookingPath, type PublicSession } from '../lib/api/publicSession'
import { INSTRUCTOR_PUBLIC_PAGE_PATH, matchPublicSessionPath, PARENT_COURSES_PATH, publicInstructorPath } from '../lib/appNavigation'
import { APP_NAME } from '../lib/brand'
import { formatAppError } from '../lib/errors'
import { calendarDateLabel } from '../lib/instructorCalendar'
import { clockLabel, sessionDateLabel, zoneLabel } from '../lib/scheduleText'

const states: Record<PublicSession['status'], [StatusTone, string]> = {
  open: ['positive', 'Open'], full: ['neutral', 'Not taking bookings'], cancelled: ['danger', 'Cancelled'], past: ['neutral', 'Already started'],
}

export default function PublicSessionPage() {
  const { user } = useAuth()
  const { pathname, navigate } = useAppPath()
  const link = matchPublicSessionPath(pathname), instructor = user?.role === 'instructor'
  const { data: session, error, reload } = useLoaded(link ? pathname : null, () => fetchPublicSession(link!), true)
  useEffect(() => {
    if (!session) return
    const original = document.title
    document.title = `${session.course} · ${sessionDateLabel(session.date)} · ${APP_NAME}`
    return () => { document.title = original }
  }, [session])
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const { pathname: path, search } = new URL(event.currentTarget.href)
    navigate(path + search)
    window.scrollTo(0, 0)
  }
  const moved = session && (session.base_date !== session.date || session.base_start !== session.start)
  const others = session && <ActionLink href={publicInstructorPath(session.instructor_id)} onClick={follow}>Other times with {session.instructor}</ActionLink>
  const content = <div className="mx-auto grid w-full max-w-2xl min-w-0 gap-6 py-5 text-slate-700">
    {error && !session ? <div className="grid justify-items-start gap-2"><AlertMessage>{formatAppError(error)}</AlertMessage><ActionButton variant="secondary" onClick={reload}>Try again</ActionButton></div>
      : session === undefined ? <SkeletonCards label="Loading Session" count={1} />
        : session === null ? <EmptyState icon="event_busy" title="This Session isn’t available" description="Ask the instructor for a current link or a course code."
          action={instructor ? <ActionButton onClick={() => navigate(INSTRUCTOR_PUBLIC_PAGE_PATH)}>Public page settings</ActionButton> : undefined} />
          : <>
            <header className="grid min-w-0 gap-4 rounded-3xl bg-surface-container-low p-card-padding">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0"><h1 className="break-words text-2xl font-bold tracking-tight text-slate-900">{session.course}</h1><p className="break-words">with {session.instructor}</p></div>
                <StatusBadge tone={states[session.status][0]}>{states[session.status][1]}</StatusBadge>
              </div>
              <p className="flex items-start gap-2 text-base font-semibold text-slate-900"><MaterialIcon name="event" size={20} className="mt-0.5 shrink-0 text-slate-500" />
                <span className={session.status === 'cancelled' ? 'line-through' : undefined}>{calendarDateLabel(session.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}<br />
                  {clockLabel(session.start)} – {clockLabel(session.end)} {zoneLabel(session.timezone, session.starts_at)}</span></p>
              {moved && session.status !== 'cancelled' && <p className="text-sm">Moved from {sessionDateLabel(session.base_date)}, {clockLabel(session.base_start)}.</p>}
              {session.status === 'open' && !instructor ? <div className="grid gap-2">
                <ActionButton onClick={() => { navigate(publicSessionBookingPath(session)); window.scrollTo(0, 0) }}>{user ? 'Request this Session' : 'Sign in to request this Session'}</ActionButton>
                <p className="text-sm">The instructor confirms each request.</p>
              </div> : <div>{others}</div>}
            </header>
            <section className="grid min-w-0 gap-2"><h2 className="text-lg font-bold text-slate-900">Place</h2>
              <p className="break-words font-semibold text-slate-900">{session.place ?? 'Shown after booking.'}</p>
              {session.location && <PublicPlace place={session.location} />}
            </section>
            {session.status === 'open' && !instructor && <div>{others}</div>}
          </>}
  </div>
  if (instructor) return <InstructorShell activeTab="account" instructorName={user.fullName} onNavigate={navigate} screenTitle="Session"><div className="px-margin-screen">{content}</div></InstructorShell>
  return <ParentShell activePath={PARENT_COURSES_PATH} onNavigate={navigate} publicPreview={!user} screenTitle="Session">{content}</ParentShell>
}
