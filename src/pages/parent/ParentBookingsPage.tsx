import { BookingLedger } from '../../components/payments/BookingLedger'
import { useEffect, useState } from 'react'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { AlertMessage, Card, EmptyState, MaterialIcon } from '../../components/ui'
import { ParentShell } from '../../components/navigation/ParentShell'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { cancelCourseBooking, fetchMyCourseBookings, type ParentCourseBooking } from '../../lib/api/courseWaitlist'
import { PARENT_BOOKINGS_PATH, PARENT_COURSES_PATH, PARENT_PAYMENTS_PATH, parentEnrollPath, parentSwimmerCoursePath } from '../../lib/appNavigation'
import { useParentSwimmers } from '../../hooks/useParentSwimmers'
import { parentEnrollmentTimeLabel, tidyScheduleDays } from '../../lib/courseSchedule'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'

const ended = (row: ParentCourseBooking) => row.enrollment_status === 'inactive' || row.course_status === 'completed' || row.course_status === 'cancelled'

/** The server refuses these too. Saying so first saves the parent a failed try. */
const insideCutoff = (row: ParentCourseBooking) => Boolean(row.next_session) && row.cancellation_cutoff_hours > 0
  && new Date(row.next_session!).getTime() - Date.now() < row.cancellation_cutoff_hours * 3600_000

export function ParentBookingsPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user } = useAuth()
  const { goBack } = useAppPath()
  const { swimmers } = useParentSwimmers(user?.id)
  const [rows, setRows] = useState<ParentCourseBooking[]>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [confirm, setConfirm] = useState('')
  const [tooLate, setTooLate] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!user?.id) return
    let active = true
    void fetchMyCourseBookings()
      .then(result => { if (active) { setRows(result); setError('') } })
      .catch(err => { if (active) setError(formatAppError(err)) })
    return () => { active = false }
  }, [user?.id, attempt])

  async function cancel(row: ParentCourseBooking) {
    setBusy(row.enrollment_id)
    setError('')
    try {
      await cancelCourseBooking(row.class_id, row.child_id)
      setConfirm('')
      setAttempt(value => value + 1)
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setBusy('')
    }
  }

  /** The student's own weekly time. The course schedule covers every student's times. */
  function ownTime(row: ParentCourseBooking) {
    const enrollment = swimmers.find(swimmer => swimmer.id === row.child_id)?.enrollments.find(item => item.courseId === row.class_id && item.status !== 'inactive')
    return enrollment?.slotAssignments?.length || enrollment?.slotStartTime ? parentEnrollmentTimeLabel(enrollment) : null
  }

  const current = rows?.filter(row => !ended(row)) ?? []
  const past = rows?.filter(ended) ?? []

  return (
    <ParentShell activePath={PARENT_COURSES_PATH} onNavigate={onNavigate} screenTitle="My bookings" onBack={() => goBack(PARENT_COURSES_PATH)}>
      <div className="flex flex-col gap-5 pb-10 pt-5">
        <BookingLedger openOnly />
        {error && <div className="grid justify-items-start gap-2">
          <AlertMessage>{parentErrorMessage(error)}</AlertMessage>
          {!rows && <Button variant="secondary" onClick={() => setAttempt(value => value + 1)}>Try again</Button>}
        </div>}
        {!rows ? !error && <SkeletonRows label="Loading bookings" count={3} />
          : <>
            <section className="grid gap-3" aria-labelledby="current-bookings">
              <h2 id="current-bookings" className="text-base font-bold">Enrolled</h2>
              {current.length === 0 ? <EmptyState title="No enrolled courses yet" description="Courses you join appear here." icon="event_available"
                action={<Button onClick={() => onNavigate(parentEnrollPath({ from: PARENT_BOOKINGS_PATH }))}>Find a course</Button>} />
                : <ul className="stagger grid gap-3">{current.map(row => <li key={row.enrollment_id}>
                  <Card variant="outline" className="gap-3 rounded-2xl bg-white">
                    <div className="grid gap-1">
                      <h3 className="text-lg font-bold">{row.course_name}</h3>
                      <p className="text-sm text-on-surface-variant">{row.child_name} with {row.instructor_name}</p>
                      <p className="text-sm">{ownTime(row) || tidyScheduleDays(row.schedule_details) || 'Schedule to be confirmed'}</p>
                      <p className="text-sm">{row.location || 'Location to be confirmed'}</p>
                      <p className="flex items-center gap-1.5 text-sm font-semibold">
                        <MaterialIcon name="event_available" size={18} className="text-sky-800" />
                        {row.next_session ? `Next Session ${new Date(row.next_session).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: row.timezone })}` : 'No upcoming Session'}
                      </p>
                    </div>
                    {confirm === row.enrollment_id && tooLate ? <div className="rounded-xl bg-slate-100 p-3">
                      <p className="text-sm text-amber-950">It’s too late to cancel before the next Session. {row.instructor_name} asks for {row.cancellation_cutoff_hours} hours’ notice. Contact them, or try again after that Session.</p>
                      <Button variant="secondary" className="mt-3" onClick={() => setConfirm('')}>OK</Button>
                    </div> : confirm === row.enrollment_id ? <div className="rounded-xl bg-slate-100 p-3">
                      <p className="text-sm text-amber-950">This removes {row.child_name} from the whole course. {row.cancellation_cutoff_hours > 0 ? `You can cancel up to ${row.cancellation_cutoff_hours} hours before the next Session. ` : ''}Payments aren’t refunded automatically, so ask your instructor about a refund.</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button disabled={busy === row.enrollment_id} onClick={() => void cancel(row)}>{busy === row.enrollment_id ? 'Cancelling…' : 'Yes, cancel'}</Button>
                        <Button variant="secondary" disabled={Boolean(busy)} onClick={() => setConfirm('')}>Keep my place</Button>
                      </div>
                    </div> : <div className="flex flex-wrap gap-2">
                      <Button className="whitespace-nowrap px-3" onClick={() => onNavigate(parentSwimmerCoursePath(row.child_id, row.class_id, { from: PARENT_BOOKINGS_PATH }))}>View course</Button>
                      <Button variant="ghost" className="whitespace-nowrap px-3 text-error" onClick={() => { setError(''); setTooLate(insideCutoff(row)); setConfirm(row.enrollment_id) }}>Cancel enrollment</Button>
                    </div>}
                  </Card>
                </li>)}</ul>}
            </section>
            {past.length > 0 && <section className="grid gap-3" aria-labelledby="past-bookings">
              <h2 id="past-bookings" className="text-base font-bold">Past or cancelled</h2>
              <ul className="stagger grid gap-2">{past.map(row => <li key={row.enrollment_id} className="rounded-xl bg-surface-container-low p-3">
                <p className="font-semibold">{row.course_name}</p>
                <p className="text-sm text-on-surface-variant">{row.child_name} · {row.course_status === 'cancelled' ? 'Course cancelled' : 'Enrollment ended'}</p>
              </li>)}</ul>
            </section>}
            <Button variant="ghost" className="-ml-3 self-start" onClick={() => onNavigate(PARENT_PAYMENTS_PATH)}>Receipts and past requests</Button>
          </>}
      </div>
    </ParentShell>
  )
}
