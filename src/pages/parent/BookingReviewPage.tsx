import { useStudentWords } from '../../contexts/useStudentWords'
import { PlaceDetails } from '../../components/parent/schedule/PlaceDetails'
import { PolicyList } from '../../components/parent/schedule/PolicyList'
import { ActionButton } from '../../components/ui/ActionButton'
import { useLoaded } from '../../hooks/useLoaded'
import { fetchCoursePolicy, type LocationCard } from '../../lib/api/schedule'
import { Field } from '../../components/ui/Field'
import { controlClass } from '../../components/ui/styles'
import { timeZoneLabel } from '../../lib/timeZone/calendar'
import { useEnrollmentSeason } from '../../hooks/useEnrollmentSeason'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ParentShell } from '../../components/navigation/ParentShell'
import { BookingPolicy } from '../../components/payments/BookingPolicy'
import { AlertMessage, Button, Input, ProfileAvatar } from '../../components/ui'
import { bookingPriceLabel } from '../../lib/billing'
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
  const words = useStudentWords()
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
  const [adding, setAdding] = useState(false)
  const [newStudent, setNewStudent] = useState({ firstName: '', lastName: '', dateOfBirth: '' })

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
  const policy = useLoaded(course?.id ?? null, () => fetchCoursePolicy(course!.id))
  const waiting = slot?.remaining === 0
  const isNew = adding || !swimmers.length
  const student = swimmers.find(s => s.id === studentId) ?? (!studentId && swimmers.length === 1 ? swimmers[0] : undefined)
  const back = () => goBack(parentEnrollPath({ instructorId: teacher?.id, offering: course?.id, childId: studentId }))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lock.current || !preview.ready || !policy.data || !user || !course || !slot || !accepted || loading || error) return
    lock.current = true
    setBusy(true)
    setProblem('')
    try {
      let childId = (isNew ? null : student?.id) || created.current
      if (!childId && isNew) {
        childId = await createChildForParent({ ...newStudent, notes: '' })
        created.current = childId
        select(childId)
        setAdding(false)
        await refresh()
      }
      if (!childId) throw new Error('Choose who is coming to continue.')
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
    <div className="mx-auto grid w-full min-w-0 max-w-xl gap-4 py-5 text-primary">
      {loadError || error ? <>
        <AlertMessage>{loadError || error}</AlertMessage>
        <Button onClick={() => { setLoadError(''); retry(v => v + 1); void refresh() }}>Retry</Button>
      </> : !catalog || loading ? <SkeletonCards layout="session" count={1} label="Loading booking details…" /> :
      !teacher || !course || !slot ? <>
        <AlertMessage>This time is no longer available. Choose another Session or check your existing bookings.</AlertMessage>
        <Button onClick={back}>Choose another time</Button>
        <Button variant="secondary" onClick={() => navigate(PARENT_BOOKINGS_PATH)}>My bookings</Button>
      </> : <>
        <section className="flat-section grid min-w-0 gap-4 break-words">
          <div className="flex items-center gap-3">
            <ProfileAvatar name={teacher.name} size="md"/>
            <div className="min-w-0"><h2 className="text-lg font-bold">{course.name}</h2>
              <p className="text-sm">{teacher.name} · {course.format}</p></div>
          </div>
          <div className="rounded-lg bg-aqua-mist p-3">
            <strong>Every {weekdayLong(slot.day)} · {formatTimeRange12h(slot.start, slot.end)}</strong>
            <p className="text-sm">{course.minutes} minutes · {timeZoneLabel(course.timezone)}</p>
          </div>
          <EnrollmentSeasonPreview {...preview} />
          <PlaceDetails place={slot.venue} location={slot as Partial<LocationCard>} />
          <div className="grid gap-2"><h3 className="font-bold">Cancellation policy</h3>
            {policy.data ? <PolicyList policy={policy.data} /> : policy.error ? <div className="grid justify-items-start gap-2"><AlertMessage>Couldn’t load the cancellation policy.</AlertMessage>
              <ActionButton variant="secondary" size="sm" disabled={policy.loading} onClick={policy.reload}>Try again</ActionButton></div> : <p role="status" className="text-sm">Loading policy…</p>}</div>
          <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-3 font-bold">
            <span>Booking price</span><span>{bookingPriceLabel(course.price, 'USD')}</span>
          </div>
        </section>
        <form onSubmit={submit}>
          <fieldset disabled={busy} className="flat-section grid min-w-0 gap-4">
            {!isNew ? <div className="grid gap-1"><Field id="booking-student" label={words.One}>
              <select id="booking-student" required className={controlClass} value={student?.id || ''}
                onChange={e => { select(e.target.value); accept(false); setProblem('') }}>
                <option value="" disabled>Select {words.one}</option>
                {swimmers.map(s => <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>)}
              </select>
            </Field>
              <Button type="button" variant="ghost" size="sm" className="justify-self-start"
                onClick={() => { created.current = null; setAdding(true); accept(false); setProblem('') }}>Add another {words.one}</Button>
            </div> : <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold">Add {words.one}</h2>
                {swimmers.length > 0 && <Button type="button" variant="ghost" size="sm"
                  onClick={() => { setAdding(false); accept(false); setProblem('') }}>Choose existing {words.one}</Button>}
              </div>
              <p className="text-sm text-on-surface-variant">This can be you or a family member.</p>
              <Input label="First name" required value={newStudent.firstName} onChange={e => setNewStudent({ ...newStudent, firstName: e.target.value })}/>
              <Input label="Last name" required value={newStudent.lastName} onChange={e => setNewStudent({ ...newStudent, lastName: e.target.value })}/>
              <Input label="Date of birth" type="date" required value={newStudent.dateOfBirth} onChange={e => setNewStudent({ ...newStudent, dateOfBirth: e.target.value })}/>
            </>}
            <BookingPolicy accepted={accepted} onChange={accept}/>
            <p className="text-sm text-slate-600"> {waiting ? 'This time is full. Join the waitlist for this weekly Session. If a place opens, we’ll ask if you still want it.' :
              'Your instructor must accept this request to reserve the spot.'}
              {!waiting && slot.waitlist && ` If another ${words.one} gets the last spot first, we’ll add you to the waitlist.`}
              {course.price > 0 && ' Checkout opens after acceptance. Nothing is charged now.'}</p>
            {problem && <AlertMessage>{problem}</AlertMessage>}
            <Button type="submit" fullWidth disabled={busy || !preview.ready || !policy.data || !accepted || (!isNew && !student)}>
              {busy ? 'Sending request…' : waiting ? 'Join waitlist' : 'Request booking'}
            </Button>
          </fieldset>
        </form>
      </>}
    </div>
  </ParentShell>
}
