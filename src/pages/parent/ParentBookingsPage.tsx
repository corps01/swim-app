import { BookingLedger } from '../../components/payments/BookingLedger'
import { useEffect,useState } from 'react'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { AlertMessage,Card,EmptyState,MaterialIcon } from '../../components/ui'
import { ParentShell } from '../../components/navigation/ParentShell'
import { useAuth } from '../../hooks/useAuth'
import { cancelCourseBooking,fetchMyCourseBookings,type ParentCourseBooking } from '../../lib/api/courseWaitlist'
import { PARENT_COURSES_PATH, parentEnrollPath } from '../../lib/appNavigation'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'

export function ParentBookingsPage({onNavigate}:{onNavigate:(path:string)=>void}) {
 const {user}=useAuth(),[rows,setRows]=useState<ParentCourseBooking[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(''),[confirm,setConfirm]=useState('')
 async function load(){setLoading(true);setError('');try{setRows(await fetchMyCourseBookings())}catch(e){setError(formatAppError(e))}finally{setLoading(false)}}
 useEffect(() => {
   if (!user?.id) return
   let active = true
   void fetchMyCourseBookings()
     .then(result => { if (active) setRows(result) })
     .catch(err => { if (active) setError(formatAppError(err)) })
     .finally(() => { if (active) setLoading(false) })
   return () => { active = false }
 }, [user?.id])
 async function cancel(row:ParentCourseBooking){setBusy(row.enrollment_id);setError('');try{await cancelCourseBooking(row.class_id,row.child_id);setConfirm('');await load()}catch(e){setError(formatAppError(e))}finally{setBusy('')}}
 const active=rows.filter(r=>r.enrollment_status!=='inactive'&&r.course_status!=='completed'&&r.course_status!=='cancelled'),past=rows.filter(r=>r.enrollment_status==='inactive'||r.course_status==='completed'||r.course_status==='cancelled')
 const visible=[...active,...past.filter(r=>!active.some(a=>a.enrollment_id===r.enrollment_id))]
 return <ParentShell activePath={PARENT_COURSES_PATH} onNavigate={onNavigate} screenTitle="My bookings" onBack={()=>onNavigate(PARENT_COURSES_PATH)}><div className="flex flex-col gap-4 pb-10 pt-4">
      <BookingLedger/><p className="text-sm text-slate-600">Review the schedule and cancellation options below.</p>{error&&<AlertMessage>{parentErrorMessage(error)}</AlertMessage>}{loading&&rows.length===0?<SkeletonRows label="Loading bookings" count={3} />:visible.length===0?<EmptyState title="No scheduled enrollments yet" description="Courses you join appear here." icon="event_available" action={<Button onClick={() => onNavigate(parentEnrollPath({ from: PARENT_COURSES_PATH }))}>Find a course</Button>} />:<><h2 className="text-base font-bold">Upcoming and current</h2><ul className="grid gap-3">{active.map(row=><li key={row.enrollment_id}><Card variant="outline" className="gap-3"><div className="flex items-start gap-3"><MaterialIcon name="event_available" size={22} className="text-sky-800"/><div><h3 className="font-bold">{row.course_name}</h3><p className="text-sm text-slate-600">{row.child_name} · {row.instructor_name}</p><p className="text-sm text-slate-600">{row.location||'Location to be confirmed'} · {row.schedule_details||'Schedule to be confirmed'}</p><p className="mt-1 text-sm font-semibold">{row.next_session?`Next Session ${new Date(row.next_session).toLocaleString()}`:'No upcoming Session found'}</p></div></div>{confirm===row.enrollment_id?<div className="rounded-lg border border-amber-300 bg-amber-50 p-3"><p className="text-sm text-amber-950">Cancelling removes this student from the entire Course. {row.cancellation_cutoff_hours>0?`The cutoff is ${row.cancellation_cutoff_hours} hours before the next Session.`:'There is no time-based cancellation cutoff.'} This action does not refund external payments; existing payment records and provider receipts remain with your instructor/provider.</p><div className="mt-3 flex flex-wrap gap-2"><Button disabled={busy===row.enrollment_id} onClick={()=>void cancel(row)}>{busy===row.enrollment_id?'Cancelling…':'Confirm cancellation'}</Button><Button variant="secondary" disabled={Boolean(busy)} onClick={()=>setConfirm('')}>Keep booking</Button></div></div>:<Button variant="secondary" onClick={()=>setConfirm(row.enrollment_id)}>Cancel Course enrollment</Button>}</Card></li>)}</ul>{past.length>0&&<><h2 className="mt-3 text-base font-bold">Past or cancelled</h2><ul className="grid gap-3">{past.map(row=><li key={row.enrollment_id}><Card variant="outline"><p className="font-semibold">{row.course_name} · {row.child_name}</p><p className="text-sm text-slate-600">{row.course_status==='cancelled'?'Course cancelled':'Enrollment ended'}</p></Card></li>)}</ul></>}</>}</div></ParentShell>
}
