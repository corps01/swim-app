import { useEffect, useState } from 'react'
import { ChangeSummary } from '../../components/instructor/calendar/ChangeSummary'
import { useInstructorRequests } from '../../components/instructor/calendar/useInstructorRequests'
import { FamilyLink } from '../../components/instructor/FamilyLink'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { AlertMessage, EmptyState, Input, MaterialIcon, Popup, StatusBadge, type StatusTone } from '../../components/ui'
import { ActionButton } from '../../components/ui/ActionButton'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { WorkspaceTabs } from '../../components/ui/WorkspaceTabs'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { reviewBookingRequest } from '../../lib/api/bookingRequests'
import { reviewScheduleRequest, type CoursePolicy, type DescribedItem, type ScheduleProblem, type ScheduleRequest } from '../../lib/api/schedule'
import { INSTRUCTOR_HOME_PATH, instructorRequestsPath } from '../../lib/appNavigation'
import { cn } from '../../lib/cn'
import { closedForInstructor } from '../../lib/billing'
import { formatAppError } from '../../lib/errors'
import { requestLine, requestStudents, requestTitle, type PendingRequest } from '../../lib/instructorRequests'
import { amountLabel, clockLabel, instantLabel, policyLines, problemText, weekdayLabel, whenLabel } from '../../lib/scheduleText'
import { getDeviceTimeZone } from '../../lib/timeZone/device'

const TABS = [{ id: 'pending', label: 'To review', icon: 'inbox' }, { id: 'history', label: 'History', icon: 'history' }] as const
type Booking = Extract<PendingRequest, { type: 'booking' }>['booking']

/** Each time that no longer works, by student and date. */
function Conflict({ request, problems }: { request: ScheduleRequest; problems: ScheduleProblem[] }) {
  const item = (n: number) => request.items[n]
  return <AlertMessage>
    <p className="font-semibold">Not approved. Every existing booking is unchanged.</p>
    <ul>{problems.map(p => <li key={p.item}>{item(p.item) ? `${item(p.item).student}, ${item(p.item).after ? whenLabel(item(p.item).after) : item(p.item).course}: ` : ''}{p.message ?? problemText(p.reason)}</li>)}</ul>
    <p>Decline the request, or approve it again once the time is free.</p>
  </AlertMessage>
}

function Policies({ items }: { items: DescribedItem[] }) {
  const policies = [...new Map(items.filter(i => i.policy).map(i => [i.policy.id ?? i.class, i])).values()]
  return <>{policies.map(item => <div key={item.class} className="text-xs text-slate-600">
    <p className="font-semibold text-slate-700">Cancellation policy{policies.length > 1 ? ` · ${item.course}` : ''}</p>
    <ul>{policyLines(item.policy as CoursePolicy).map(line => <li key={line.label}>{line.label}: {line.value}</li>)}</ul>
  </div>)}</>
}

function Times({ request }: { request: ScheduleRequest }) {
  const students = new Set(request.items.map(i => i.child)).size, short = request.items.length <= 3
  const row = (item: DescribedItem & { id: string }) => <li key={item.id} className="py-2">
    {(students > 1 || !item.before) && <p className="text-sm font-semibold text-slate-900">{[students > 1 && item.student_name, !item.before && item.course].filter(Boolean).join(' · ')}</p>}
    <ChangeSummary before={item.before} after={item.after} />
  </li>
  const first = request.items[0], last = request.items.at(-1)
  if (short) return <ul>{request.items.map(row)}</ul>
  return <div className="text-sm text-slate-700">
    <p className="font-semibold text-slate-900">{first.course}</p>
    <p>{whenLabel(first.after)} to {last && whenLabel(last.after)}</p>
    <Popup title={requestTitle(request)} description={requestStudents(request.items)} trigger={open => <ActionButton variant="secondary" className="mt-2" onClick={open}>View all {request.items.length} Sessions</ActionButton>}>
      <ul className="divide-y divide-slate-200">{request.items.map(row)}</ul>
    </Popup>
  </div>
}

function bookingStatus(b: Booking): { tone: StatusTone; label: string } {
  if (b.status === 'declined') return { tone: 'neutral', label: closedForInstructor(b.instructor_note)?.label ?? 'Declined' }
  return b.payment_status === 'refunded' ? { tone: 'neutral', label: 'Refunded' } : b.payment_status === 'paid' ? { tone: 'positive', label: 'Approved · Paid' }
    : b.payment_status === 'pending_paypal' ? { tone: 'attention', label: 'Approved · Payment processing' } : { tone: 'attention', label: 'Approved · Awaiting payment' }
}
const requestStatus = { pending: { tone: 'attention', label: 'To review' }, approved: { tone: 'positive', label: 'Approved' }, declined: { tone: 'neutral', label: 'Declined' }, withdrawn: { tone: 'neutral', label: 'Withdrawn by the family' } } as const

function RequestCard({ row, focused, onDone }: { row: PendingRequest; focused: boolean; onDone: (message: string) => void }) {
  const [busy, setBusy] = useState<'approve' | 'decline' | null>(null), [declining, setDeclining] = useState(false)
  const [reply, setReply] = useState(''), [error, setError] = useState(''), [problems, setProblems] = useState<ScheduleProblem[] | null>(null)
  const booking = row.type === 'booking' ? row.booking : null, request = row.type === 'schedule' ? row.request : null
  const pending = booking ? booking.status === 'pending_review' : request!.status === 'pending'
  const who = booking ? booking.swimmer_name : requestStudents(request!.items), family = booking ? booking.parent_name : request!.family
  const status = booking ? bookingStatus(booking) : requestStatus[request!.status]
  const conflict = problems ?? request?.conflict, note = booking ? booking.parent_note : request!.note, answer = booking ? booking.instructor_note : request!.instructor_note
  const automatic = closedForInstructor(answer)
  const titleId = `request-${row.id}`

  async function decide(action: 'approve' | 'decline') {
    if (busy) return
    setBusy(action); setError('')
    try {
      const result = booking ? await reviewBookingRequest({ requestId: row.id, action, instructorNote: reply.trim() || undefined }) : await reviewScheduleRequest(row.id, action, reply.trim() || undefined)
      if (result.status === 'conflict') { setProblems('problems' in result ? result.problems : []); setBusy(null); return }
      onDone(result.status === 'waitlisted' ? `The last place was taken. ${who} is on the waitlist.`
        : action === 'approve' && result.status === 'declined' ? `The last place was taken, so ${who}’s request was closed.`
          : `${action === 'approve' ? 'Approved' : 'Declined'}: ${requestLine(row)}. The family was notified.`)
    } catch (err) { setError(formatAppError(err)); setBusy(null) }
  }

  return <article aria-labelledby={titleId} id={row.id} tabIndex={-1} className={cn('flat-row grid scroll-mt-24 gap-3 outline-none', focused && 'rounded-2xl bg-surface-container-low p-card-padding')}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h2 id={titleId} className="break-words text-base font-bold text-slate-900">{who} · {booking ? 'Weekly time' : requestTitle(request!)}</h2>
        <p className="text-xs text-slate-600">Asked {instantLabel(row.at, getDeviceTimeZone())}</p>
      </div>
      {!pending && <StatusBadge tone={status.tone}>{status.label}</StatusBadge>}
    </div>
    {booking ? <div className="text-sm text-slate-700">
      <p className="font-semibold text-slate-900">{booking.course_name}{booking.course_type ? ` · ${booking.course_type}` : ''}</p>
      <p>Every {weekdayLabel(booking.day_of_week)} · {clockLabel(booking.slot_start_time)} · {booking.duration_minutes} min</p>
      <p>{booking.facility_name || 'Location to confirm'}</p>
    </div> : <Times request={request!} />}
    {request && pending && request.kind === 'reschedule' && <p className="text-sm text-slate-600">The current time stays booked until you approve.</p>}
    {request?.items.some(i => i.booking_id && i.price != null) && <p className="text-sm text-slate-600">{pending ? 'Checkout opens for the family after approval' : 'Price'}: {amountLabel(request.items.reduce((n, i) => n + Number(i.booking_id ? i.price ?? 0 : 0), 0), request.items[0].currency)}</p>}
    {request && <Policies items={request.items} />}
    <div className="flex flex-wrap items-center gap-x-4">
      {request?.parent_id || booking?.parent_id ? <FamilyLink parentId={(request?.parent_id ?? booking?.parent_id)!} name={family} /> : <><span className="text-sm font-semibold text-slate-900">{family}</span>
        <a className="inline-flex min-h-11 items-center break-all text-sm text-action hover:underline" href={`mailto:${booking!.parent_email}`}>{booking!.parent_email}</a></>}
    </div>
    {note && <p className="break-words rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-700"><span className="font-semibold">Family note:</span> {note}</p>}
    {answer && !(automatic && !automatic.text) && <p className="break-words text-sm text-slate-700">{automatic ? automatic.text : <><span className="font-semibold">Your reply:</span> {answer}</>}</p>}
    {!pending && request?.decided_at && <p className="text-xs text-slate-600">{status.label} {instantLabel(request.decided_at, getDeviceTimeZone())}</p>}
    {pending && conflict && conflict.length > 0 && <Conflict request={request!} problems={conflict} />}
    {error && <AlertMessage>{error}</AlertMessage>}
    {pending && <div className="grid gap-3 sm:max-w-xl">
      <Input id={`reply-${row.id}`} label="Reply (optional)" maxLength={500} value={reply} disabled={!!busy} onChange={event => setReply(event.target.value)} />
      {declining ? <div className="grid gap-2">
        <p className="text-sm font-semibold text-slate-900">Decline this request? {request?.kind === 'reschedule' ? 'The current time stays booked, and the family' : 'The family'} is told right away.</p>
        <div className="flex flex-wrap gap-2"><ActionButton variant="secondary" disabled={!!busy} onClick={() => setDeclining(false)}>Keep request</ActionButton>
          <ActionButton className="bg-red-600 hover:bg-red-700" disabled={!!busy} onClick={() => void decide('decline')}>{busy ? 'Declining…' : 'Decline request'}</ActionButton></div>
      </div> : <div className="flex flex-wrap gap-2">
        <ActionButton variant="secondary" className="flex-1 sm:flex-none" disabled={!!busy} onClick={() => setDeclining(true)}>Decline</ActionButton>
        <ActionButton className="flex-1 sm:flex-none" disabled={!!busy || Boolean(booking && !booking.swimmer_id)} onClick={() => void decide('approve')}>{busy === 'approve' ? 'Approving…' : 'Approve'}</ActionButton>
      </div>}
    </div>}
  </article>
}

export default function InstructorRequestsPage() {
  const { user } = useAuth(), { search, navigate, replace, goBack } = useAppPath()
  const params = new URLSearchParams(search), view = params.get('view') === 'history' ? 'history' : 'pending', focus = params.get('request') ?? ''
  const { rows, loading, error, refresh } = useInstructorRequests(user?.id ?? '', view)
  const [notice, setNotice] = useState('')
  const target = rows.find(row => row.id === focus || (row.type === 'schedule' && row.request.items.some(i => i.booking_id === focus)))?.id

  // A link to a request that was already answered opens it in the history.
  useEffect(() => {
    if (focus && !loading && !error && !target && view === 'pending' && !notice) replace(instructorRequestsPath({ view: 'history', request: focus }))
  }, [focus, loading, error, target, view, notice, replace])
  useEffect(() => {
    const element = target ? document.getElementById(target) : null
    element?.scrollIntoView({ block: 'start' })
    element?.focus({ preventScroll: true })
  }, [target])

  return <InstructorShell activeTab="agenda" onNavigate={navigate} instructorName={user?.fullName ?? 'Instructor'} screenTitle="Requests" onBack={() => goBack(INSTRUCTOR_HOME_PATH)}>
    <div className="flex flex-col gap-4 px-margin-screen pb-10 pt-5">
      <WorkspaceTabs id="requests" label="Requests" items={TABS} active={view} onSelect={id => { setNotice(''); replace(instructorRequestsPath(id === 'history' ? { view: 'history' } : {})) }} className="grid-cols-2 sm:max-w-sm" />
      <div id="requests-panel" role="tabpanel" aria-labelledby={`requests-${view}`} className="grid gap-4">
        <div role="status">{notice && <p className="flex items-start gap-2 rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-900"><MaterialIcon name="check_circle" size={20} className="shrink-0 text-emerald-700" />{notice}</p>}</div>
        {error && <div className="flex flex-col items-start gap-2"><AlertMessage>{error}</AlertMessage><ActionButton variant="secondary" onClick={refresh}>Try again</ActionButton></div>}
        {loading ? <SkeletonRows label="Loading requests" count={3} />
          : rows.length ? <div className="flat-list">{rows.map(row => <RequestCard key={row.id} row={row} focused={row.id === target} onDone={message => { setNotice(message); refresh() }} />)}</div>
            : !error && <EmptyState icon="inbox" title={view === 'pending' ? 'Nothing to review' : 'No past requests'} description={view === 'pending' ? 'New booking and schedule requests from families appear here.' : undefined}
              action={view === 'pending' ? <ActionButton onClick={() => navigate(INSTRUCTOR_HOME_PATH)}>Open Calendar</ActionButton> : undefined} />}
      </div>
    </div>
  </InstructorShell>
}
