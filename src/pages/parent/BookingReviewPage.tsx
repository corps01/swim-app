import { useEnrollmentSeason } from '../../hooks/useEnrollmentSeason'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ParentShell } from '../../components/navigation/ParentShell'
import { BookingPolicy } from '../../components/payments/BookingPolicy'
import { AlertMessage, Button, ProfileAvatar } from '../../components/ui'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { useParentSwimmers } from '../../hooks/useParentSwimmers'
import { createBookingRequest } from '../../lib/api/bookingRequests'
import { createChildForParent } from '../../lib/api/children'
import { fetchDiscoverCatalog, type DiscoverCatalog } from '../../lib/api/discover'
import { bookingPaymentPath, PARENT_WAITLIST_PATH, PARENT_BOOKINGS_PATH, PARENT_COURSES_PATH, parentEnrollPath } from '../../lib/appNavigation'
import { formatTimeRange12h, weekdayLong } from '../../lib/courseSchedule'
import { EnrollmentSeasonPreview } from '../../components/enrollment/EnrollmentSeasonPreview'
import { formatAppError } from '../../lib/errors'

export default function BookingReviewPage() {
  const { user } = useAuth()
  const { navigate, replace, search, goBack } = useAppPath()
  const params = new URLSearchParams(search)
  const { swimmers, loading, error, refresh } = useParentSwimmers(user?.id)
  const [catalog, setCatalog] = useState<DiscoverCatalog>()
  const [attempt, retry] = useState(0)
  const [loadError, setLoadError] = useState('')
  const [studentId, select] = useState(params.get('childId') || '')
  const [accepted, accept] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const lock = useRef(false)
  const created = useRef<string | null>(null)

  useEffect(() => {
    let active = true
    window.scrollTo(0, 0)
    void fetchDiscoverCatalog().then(rows => { if (active) setCatalog(rows) })
      .catch(e => { if (active) setLoadError(formatAppError(e)) })
    return () => { active = false }
  }, [attempt])

  const teacher = catalog?.instructors.find(t => t.offerings.some(c => c.id === params.get('course')))
  const course = teacher?.offerings.find(c => c.id === params.get('course'))
  const slot = course?.slots.find(s => s.id === params.get('rule') && s.start === params.get('start') && (s.remaining > 0 || s.waitlist))
  const preview = useEnrollmentSeason(course && slot
    ? {course: course.id, rule: slot.id, start: slot.start} : null, attempt)
  const waiting = slot?.remaining === 0
  const student = swimmers.find(s => s.id === studentId) ?? (!studentId && swimmers.length === 1 ? swimmers[0] : undefined)
  const back = () => goBack(parentEnrollPath({ instructorId: teacher?.id, offering: course?.id, childId: studentId }))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lock.current || !preview.ready || !user || !course || !slot || !accepted || loading || error) return
    lock.current = true
    setBusy(true)
    setProblem('')
    try {
      let childId = student?.id || created.current
      if (!childId && !swimmers.length) {
        const fields = new FormData(event.currentTarget)
        childId = await createChildForParent({
          firstName: String(fields.get('firstName') || ''), lastName: String(fields.get('lastName') || ''),
          dateOfBirth: String(fields.get('birthDate') || ''), notes: '',
        })
        created.current = childId
        select(childId)
        await refresh()
      }
      if (!childId) throw new Error('Select a student to continue.')
      const request = await createBookingRequest({
        courseId: course.id, slotId: slot.id, slotStart: slot.start,
        swimmerId: childId, price: course.price, accepted,
      })
      replace(request.status === 'waitlisted' ? PARENT_WAITLIST_PATH : bookingPaymentPath(request.id))
    } catch (err) {
      setProblem(formatAppError(err))
    } finally {
      setBusy(false)
      lock.current = false
    }
  }

  return <ParentShell activePath={PARENT_COURSES_PATH} onNavigate={navigate} screenTitle="Review booking" onBack={back}>
    <div className="mx-auto grid w-full min-w-0 max-w-xl gap-4 py-5 text-[#0B2545]">
      {loadError || error ? <>
        <AlertMessage>{loadError || error}</AlertMessage>
        <Button onClick={() => { setLoadError(''); retry(v => v + 1); void refresh() }}>Retry</Button>
      </> : !catalog || loading ? <SkeletonCards layout="session" count={1} label="Loading booking details…" /> :
      !teacher || !course || !slot ? <>
        <AlertMessage>This time is no longer available. Choose another Session or check your existing bookings.</AlertMessage>
        <Button onClick={back}>Choose another time</Button>
        <Button variant="secondary" onClick={() => navigate(PARENT_BOOKINGS_PATH)}>My bookings</Button>
      </> : <>
        <section className="grid min-w-0 gap-4 break-words rounded-xl border border-border bg-white p-5">
          <div className="flex items-center gap-3">
            <ProfileAvatar name={teacher.name} size="md"/>
            <div className="min-w-0"><h2 className="text-lg font-bold">{course.name}</h2>
              <p className="text-sm">{teacher.name} · {course.format}</p></div>
          </div>
          <div className="rounded-lg bg-[#EFF8FF] p-3">
            <strong>Every {weekdayLong(slot.day)} · {formatTimeRange12h(slot.start, slot.end)}</strong>
            <p className="text-sm">{course.minutes} minutes · {course.timezone}</p>
          </div>
          <EnrollmentSeasonPreview {...preview} />
          <div><strong>{slot.venue || 'Location to confirm'}</strong><p>{slot.address}</p>
            {slot.notes && <p className="text-sm text-[#475569]">{slot.notes}</p>}</div>
          <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-3 font-bold">
            <span>Booking total</span><span>${course.price.toFixed(2)} USD</span>
          </div>
        </section>
        <form onSubmit={submit}>
          <fieldset disabled={busy} className="grid min-w-0 gap-4 rounded-xl border border-border bg-white p-5 [&_input:not([type=checkbox])]:min-w-0 [&_input:not([type=checkbox])]:rounded-lg [&_input:not([type=checkbox])]:border [&_input:not([type=checkbox])]:p-3">
            {swimmers.length ? <label className="grid min-w-0 gap-2 font-semibold">Student
              <select required className="min-h-11 w-full min-w-0 rounded-lg border border-border px-3" value={student?.id || ''}
                onChange={e => { select(e.target.value); accept(false); setProblem('') }}>
                <option value="" disabled>Select a student</option>
                {swimmers.map(s => <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>)}
              </select>
            </label> : <>
              <h2 className="font-bold">Add a student</h2>
              <input name="firstName" required placeholder="First name" aria-label="First name"/>
              <input name="lastName" required placeholder="Last name" aria-label="Last name"/>
              <label className="grid gap-1">Birth date<input name="birthDate" required type="date"/></label>
            </>}
            <BookingPolicy accepted={accepted} onChange={accept}/>
            <p className="text-sm text-[#475569]"> {waiting ? 'This time is full. Join the waitlist for this weekly Session. You’ll need to respond to an offer before the instructor can approve it.' :
              'Your instructor must accept this request to reserve the spot.'}
              {!waiting && slot.waitlist && ' If another student gets the last spot first, we’ll add you to the waitlist.'}
              {course.price > 0 && ' PayPal checkout opens after acceptance. Nothing is charged now.'}</p>
            {problem && <AlertMessage>{problem}</AlertMessage>}
            <Button type="submit" fullWidth disabled={busy || !preview.ready || !accepted || (swimmers.length > 0 && !student)}>
              {busy ? 'Sending request…' : waiting ? 'Join waitlist' : 'Request booking'}
            </Button>
          </fieldset>
        </form>
      </>}
    </div>
  </ParentShell>
}
