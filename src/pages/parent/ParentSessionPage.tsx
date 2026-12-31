import { useEffect, useRef, useState } from 'react'
import { CancelSession } from '../../components/parent/schedule/CancelSession'
import { EntryDetails } from '../../components/parent/schedule/EntryDetails'
import { OutcomeRow } from '../../components/parent/schedule/OutcomeRow'
import { PlaceDetails } from '../../components/parent/schedule/PlaceDetails'
import { PolicyList } from '../../components/parent/schedule/PolicyList'
import { RequestCard } from '../../components/parent/schedule/RequestCard'
import { ShareSessionLink } from '../../components/ShareSessionLink'
import { ParentShell } from '../../components/navigation/ParentShell'
import { AlertMessage, EmptyState, SectionCard, StatusBadge } from '../../components/ui'
import { ActionButton } from '../../components/ui/ActionButton'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { useLoaded } from '../../hooks/useLoaded'
import { useMinuteClock } from '../../hooks/useMinuteClock'
import { fetchMyScheduleRequests } from '../../lib/api/schedule'
import { PARENT_BOOKINGS_PATH, PARENT_COURSES_PATH, parentSchedulePath, parentSwimmerCoursePath, parseSessionLink } from '../../lib/appNavigation'
import { changeBlock, fetchLinkedSession, rescheduleLink, scheduleError, sessionStatus, timeRange } from '../../lib/familySchedule'
import { instantLabel, sessionDateLabel } from '../../lib/scheduleText'
import { refreshSessionAlarms } from '../../services/sessionAlarmSchedule'

export default function ParentSessionPage() {
  const { user } = useAuth()
  const { search, navigate, goBack } = useAppPath()
  const parsed = parseSessionLink(search), childId = parsed?.childId
  const link = parsed && childId ? { ...parsed, childId } : null
  const now = useMinuteClock().getTime()
  const { data, error, loading, reload } = useLoaded(link && user ? search + user.id : null, () => fetchLinkedSession(link!), true)
  const [cancelling, setCancelling] = useState(false)
  const [done, setDone] = useState(false)
  const session = data?.session, outcome = data?.outcome
  const requests = useLoaded(session?.pending_request ?? null, fetchMyScheduleRequests)
  const request = requests.data?.find(row => row.id === session?.pending_request)
  const result = useRef<HTMLDivElement>(null)
  useEffect(() => { if (done && outcome) result.current?.focus() }, [done, outcome])

  const status = session && sessionStatus(session, now), block = session && changeBlock(session, now)
  const upcoming = session && !session.cancelled && new Date(session.starts_at).getTime() > now
  const courseId = link?.courseId
  const again = <ActionButton onClick={() => navigate(parentSchedulePath({ courseId, childId, kind: 'one_time' }))}>Book another time</ActionButton>
  return <ParentShell activePath={PARENT_COURSES_PATH} onNavigate={navigate} screenTitle="Session" onBack={() => goBack(PARENT_BOOKINGS_PATH)}>
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-10 pt-5">
      {!link || (data && !session && !outcome) ? <EmptyState icon="event_busy" title="Session not found" description="It may have changed, or it belongs to another account."
        action={<ActionButton onClick={() => navigate(PARENT_BOOKINGS_PATH)}>My bookings</ActionButton>} />
        : error && !data ? <div className="grid justify-items-start gap-3"><AlertMessage>{scheduleError(error)}</AlertMessage><ActionButton variant="secondary" disabled={loading} onClick={reload}>Try again</ActionButton></div>
          : !data ? <SkeletonCards layout="session" count={1} label="Loading Session" />
            : <>
              {outcome?.kind === 'cancelled' && !session ? <div ref={result} tabIndex={-1} className="grid gap-4 outline-none">
                <div className="grid gap-1">
                  <h2 className="flex flex-wrap items-center gap-2 text-2xl font-bold">{outcome.course}<StatusBadge tone="danger">Cancelled</StatusBadge></h2>
                  <p className="text-sm">{outcome.student} · {instantLabel(outcome.starts_at, outcome.timezone)}</p>
                </div>
                <div role="status" className="rounded-2xl bg-surface-container-low p-card-padding"><OutcomeRow outcome={outcome} heading={false} /></div>
                <div className="flex flex-wrap gap-2">{again}<ActionButton variant="secondary" onClick={() => navigate(PARENT_BOOKINGS_PATH)}>My bookings</ActionButton></div>
              </div> : session && <>
                <section className="grid gap-3">
                  <div className="grid gap-1">
                    <h2 className="flex flex-wrap items-center gap-2 text-2xl font-bold">{session.course}
                      {status ? <StatusBadge tone={status.tone}>{status.label}</StatusBadge> : <StatusBadge tone="positive">Booked</StatusBadge>}</h2>
                    <p className="text-sm text-on-surface-variant">{session.student} with {session.instructor}</p>
                  </div>
                  <p className="text-lg font-bold">{sessionDateLabel(session.date)} · {timeRange(session)}</p>
                  {(session.moved || session.cancelled) && <p className="text-sm">{session.cancelled ? 'The instructor cancelled this Session.' : 'The instructor moved this Session.'}{session.note ? ` ${session.note}` : ''}</p>}
                  {!session.moved && !session.cancelled && session.note && <p className="text-sm">{session.note}</p>}
                  {upcoming && !cancelling && <div className="flex flex-wrap gap-2">
                    {!block && <ActionButton onClick={() => navigate(rescheduleLink(session))}>Reschedule</ActionButton>}
                    <ActionButton variant="secondary" onClick={() => setCancelling(true)}>Cancel Session</ActionButton>
                  </div>}
                  {session.cancelled && <div>{again}</div>}
                  {block === 'deadline' && <p className="text-sm text-on-surface-variant">The deadline to ask for another time was {instantLabel(session.change_by, session.timezone)}. You can still cancel, or contact {session.instructor}.</p>}
                </section>
                {cancelling && upcoming && <CancelSession session={session} onKeep={() => setCancelling(false)} onCancelled={() => {
                  setCancelling(false)
                  setDone(true)
                  reload()
                  if (user) void refreshSessionAlarms(user.id).catch(() => undefined)
                }} />}
                {outcome?.kind === 'no_show' && <SectionCard title="Missed Session"><OutcomeRow outcome={outcome} heading={false} /></SectionCard>}
                {session.pending_request && (request ? <SectionCard title="Your change request"><RequestCard request={request} onChanged={() => { requests.reload(); reload() }} /></SectionCard>
                  : requests.error ? <div className="grid justify-items-start gap-2"><AlertMessage>Couldn’t load your change request.</AlertMessage><ActionButton variant="secondary" size="sm" onClick={requests.reload}>Try again</ActionButton></div> : null)}
                <SectionCard title="Where" icon="location_on"><PlaceDetails place={session.place} location={session.location} /></SectionCard>
                {!session.cancelled && <EntryDetails key={session.starts_at} session={{ classId: session.class_id, baseDate: session.base_date, baseStart: session.base_start }} childId={session.child_id} timezone={session.timezone} />}
                <SectionCard title="Cancellation policy" icon="event_available" description={upcoming && block !== 'deadline' ? `Change or cancel by ${instantLabel(session.change_by, session.timezone)}` : undefined}>
                  <PolicyList policy={session.policy} /></SectionCard>
                {upcoming && <ShareSessionLink link={{ courseId: session.class_id, date: session.base_date, start: session.base_start }} />}
                <ActionButton variant="ghost" className="-ml-3 self-start" onClick={() => navigate(parentSwimmerCoursePath(session.child_id, session.class_id, { from: PARENT_BOOKINGS_PATH }))}>View course</ActionButton>
              </>}
            </>}
    </div>
  </ParentShell>
}
