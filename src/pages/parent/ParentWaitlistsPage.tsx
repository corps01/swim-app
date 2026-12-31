import { useStudentWords } from '../../contexts/useStudentWords'
import { timeZoneLabel } from '../../lib/timeZone/calendar'
import { scheduleRequest } from '../../lib/scheduleRequest'
import { useMinuteClock } from '../../hooks/useMinuteClock'
import { useAppPath } from '../../hooks/useAppPath'
import { MyInstructorLists } from './FamilyOpeningPreferences'
import { PolicyList } from '../../components/parent/schedule/PolicyList'
import { useLoaded } from '../../hooks/useLoaded'
import { fetchCoursePolicy } from '../../lib/api/schedule'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { AlertMessage, EmptyState, MaterialIcon } from '../../components/ui'
import { ParentShell } from '../../components/navigation/ParentShell'
import { acceptCourseWaitlistOffer, declineCourseWaitlistOffer, fetchMyCourseWaitlist, leaveCourseWaitlist, type ParentWaitlistEntry } from '../../lib/api/courseWaitlist'
import { bookingPaymentPath, parentSwimmerCoursePath, PARENT_COURSES_PATH, parentEnrollPath } from '../../lib/appNavigation'
import { weekdayLong, formatTime12h } from '../../lib/courseSchedule'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'

/** Accepting a place also accepts these terms, so they show first. */
function OfferPolicy({ courseId }: { courseId: string }) {
  const { data, error, loading, reload } = useLoaded(courseId, () => fetchCoursePolicy(courseId))
  return <div className="grid gap-1.5"><h3 className="text-sm font-bold">Cancellation policy</h3>
    {data ? <PolicyList policy={data} /> : error ? <div className="grid justify-items-start gap-2"><AlertMessage>Couldn’t load the cancellation policy.</AlertMessage>
      <Button variant="secondary" size="sm" disabled={loading} onClick={reload}>Try again</Button></div> : <p role="status" className="text-sm">Loading policy…</p>}</div>
}

export function ParentWaitlistsPage({onNavigate}:{onNavigate:(path:string)=>void}) {
  const words = useStudentWords()
  const { goBack } = useAppPath()
  const [rows,setRows] = useState<ParentWaitlistEntry[]>([])
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState('')
  const now = useMinuteClock()
  const version = useRef(0)
  const load = useCallback(async () => {
    const current = ++version.current
    setLoading(true)
    try {
      const results = await fetchMyCourseWaitlist()
      if (version.current === current) { setRows(results); setError('') }
    } catch (e) {
      if (version.current === current) setError(formatAppError(e))
    } finally {
      if (version.current === current) setLoading(false)
    }
  },[])
  useEffect(()=>{
    const cancel = scheduleRequest(load)
    const invalidate = () => { version.current++ }
    window.addEventListener('focus', load)
    return () => {
      cancel()
      invalidate()
      window.removeEventListener('focus', load)
    }
  },[load])

  async function act(row:ParentWaitlistEntry,action:'accept'|'decline'|'leave') {
    if(busy) return
    setBusy(row.id)
    setError('')
    try {
      if(action==='accept') {
        const result = await acceptCourseWaitlistOffer(row.id)
        onNavigate(result.booking_id ? bookingPaymentPath(result.booking_id) : parentSwimmerCoursePath(row.child_id,row.class_id))
        return
      }
      if(action==='decline') await declineCourseWaitlistOffer(row.id)
      else await leaveCourseWaitlist(row.id)
      await load()
    } catch(e) { setError(formatAppError(e)) }
    finally { setBusy('') }
  }

  return <ParentShell activePath={PARENT_COURSES_PATH} onNavigate={onNavigate} screenTitle="My waitlists" onBack={() => goBack(PARENT_COURSES_PATH)}>
    <div className="grid min-w-0 gap-6 py-5 text-ocean-navy">
      <MyInstructorLists />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><h2 className="font-bold">Course waitlists</h2>
          <p className="mt-1 text-sm text-slate-600">Offers expire. No payment is taken here.</p></div>
        <Button variant="ghost" className="-mr-3 shrink-0" leadingIcon={<MaterialIcon name="refresh" size={18}/>} disabled={loading || !!busy} onClick={()=>void load()}>Refresh</Button>
      </div>
      {error && <AlertMessage>{parentErrorMessage(error)}</AlertMessage>}
      {loading && !rows.length ? <SkeletonRows label="Loading waitlists" count={3}/> :
        !rows.length && !error ? <EmptyState title="No active course waitlists" description="When a session time is full, choose Join waitlist on it and it appears here." icon="event_available" action={<Button onClick={() => onNavigate(parentEnrollPath({ from: PARENT_COURSES_PATH }))}>Find a course</Button>} /> :
        <ul className="stagger flat-list">{rows.map(row=>{
          const offered = row.status==='offered'
          const expires = row.offer_expires_at ? new Date(row.offer_expires_at) : null
          const expired = expires && expires.getTime()<=now.getTime()
          return <li key={row.id}><div className="flex flex-col gap-3 break-words">
            <div><h2 className="font-bold">{row.course_name} · {row.child_name}</h2>
              <p className="text-sm text-slate-600">{[row.instructor_name,row.location].filter(Boolean).join(' · ')}</p>
              {row.day_of_week && row.slot_start_time && <p className="font-semibold">{weekdayLong(row.day_of_week)} · {formatTime12h(row.slot_start_time)} · {timeZoneLabel(row.timezone)}</p>}
            </div>
            {!offered ? <p>Queue position {row.position ?? '—'}</p> : expired ? <p>This offer expired. Refresh to update the queue.</p> : <>
              <p className="font-bold text-sky-800">Reserved until {expires?.toLocaleString()}</p>
              <p className="text-sm">{row.requested ? 'Waiting for instructor approval before the hold expires.' :
                row.booking_id ? 'Accept to send this time to your instructor for approval before the hold expires.' : `Accept to enroll your ${words.one} in this course.`}</p>
              {!row.requested && <OfferPolicy courseId={row.class_id} />}
            </>}
            <div className="flex flex-wrap gap-2">
              {offered && !expired && (row.requested && row.booking_id ?
                <Button onClick={()=>onNavigate(bookingPaymentPath(row.booking_id!))}>Booking status</Button> :
                <Button disabled={!!busy} onClick={()=>void act(row,'accept')}>Accept offer</Button>)}
              {!expired && <Button variant="secondary" disabled={!!busy} onClick={()=>void act(row,offered?'decline':'leave')}>
                {offered?'Decline offer':'Leave waitlist'}
              </Button>}
            </div>
          </div></li>
        })}</ul>}
    </div>
  </ParentShell>
}
