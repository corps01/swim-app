import { BookingPolicy } from '../../../components/payments/BookingPolicy'
import { useRef, useState } from 'react'
import { AlertMessage, Button, EmptyState } from '../../../components/ui'
import { SkeletonCards } from '../../../components/ui/LoadingSkeleton'
import type { DiscoverCatalog, DiscoverOffering, OpenSession } from '../../../lib/api/discover'
import { createBookingRequest } from '../../../lib/api/bookingRequests'
import { createChildForParent } from '../../../lib/api/children'
import { bookingPaymentPath } from '../../../lib/appNavigation'
import { formatAppError } from '../../../lib/errors'
import { useAuth } from '../../../hooks/useAuth'
import { useParentSwimmers } from '../../../hooks/useParentSwimmers'
import { useAppPath } from '../../../hooks/useAppPath'

export function DiscoverProfile({catalog,instructorId,offering,error,retry}:{
  catalog:DiscoverCatalog|null; instructorId:string; offering?:string|null; error:boolean; retry:()=>void
}) {
  const instructor=catalog?.instructors.find(t=>t.id===instructorId)
  if(error) return <Button type="button" onClick={retry}>Retry loading courses</Button>
  if(!catalog) return <SkeletonCards count={2} label="Loading courses"/>
  if(!instructor) return <EmptyState title="No open sessions"/>
  const courses=instructor.offerings.filter(c=>!offering || offering===c.id || offering===c.name)
  return <section className="grid gap-4 py-4">
    <h2 className="font-bold">{instructor.name} · {instructor.headline}</h2><p>{instructor.about}</p>
    {!courses.length && <p>This course has no available times.</p>}
    {courses.map(course=><BookingForm key={course.id} course={course} instructorId={instructorId}/>)}
  </section>
}

function BookingForm({course,instructorId}:{course:DiscoverOffering;instructorId:string}) {
  const {user}=useAuth()
  const {navigate,search}=useAppPath()
  const {swimmers,loading,error,refresh}=useParentSwimmers(user?.id)
  const params=new URLSearchParams(search)
  const [chosen,choose]=useState(params.get('childId') || '')
  const [slot,pick]=useState<OpenSession|undefined>(()=>course.slots.find(s=>s.id+'@'+s.start===params.get('session')))
  const [email,setEmail]=useState('')
  const [first,setFirst]=useState('')
  const [last,setLast]=useState('')
  const [dob,setDob]=useState('')
  const submitting=useRef(false)
  const [accepted,accept]=useState(false)
  const [busy,setBusy]=useState(false)
  const [problem,setProblem]=useState('')
  const student=swimmers.find(s=>s.id===chosen) ?? swimmers[0]
  async function submit(){
    if(!user || !slot || !accepted || submitting.current) return
    submitting.current=true
    setBusy(true)
    setProblem('')
    try {
      if(!/^\S+@\S+\.\S+$/.test(email.trim())) throw new Error('Enter your email address.')
      let id=student?.id
      if(!id){
        id=await createChildForParent({firstName:first,lastName:last,dateOfBirth:dob,notes:''})
        choose(id)
        await refresh()
      }
      const result=await createBookingRequest({instructorId,courseId:course.id,slotId:slot.id,slotStart:slot.start,
        dayOfWeek:slot.day,facilityId:slot.facilityId,swimmerId:id,swimmerName:student?student.firstName+' '+student.lastName:first+' '+last,
        parentName:user.fullName,parentEmail:email.trim(),bookingPermissionGranted:true,policyAccepted:accepted})
      navigate(bookingPaymentPath(result.id))
    } catch(e){setProblem(formatAppError(e))}
    finally {submitting.current=false;setBusy(false)}
  }
  return <article className="grid min-w-0 gap-3 overflow-x-hidden rounded-xl border border-border bg-[#F8FAFC] p-4">
    <h3 className="font-bold">{course.name} · {course.format} · ${course.price.toFixed(2)} USD</h3>
    <p>{course.description}</p><p>Weekly · {course.minutes} minutes · {course.timezone}</p>
    {course.slots.map((s,i)=><button key={s.id+s.start} type="button" disabled={busy} aria-pressed={slot===s}
      className="grid gap-1 rounded-lg border border-border p-3 text-left aria-pressed:bg-primary aria-pressed:text-white" onClick={()=>{pick(s);accept(false)}}>
      <strong>{course.openTimes[i]} · {s.remaining} available</strong>
      <span>{s.from} – {s.until || 'ongoing'}</span><span>{s.venue} {s.address}</span><span>{s.notes}</span>
    </button>)}
    {slot && (loading ? <p>Loading students…</p> : error ? <Button type="button" onClick={()=>void refresh()}>Retry students</Button> :
      <fieldset disabled={busy} className="grid min-w-0 gap-3 [&_input]:min-w-0 [&_input]:rounded-lg [&_input]:border [&_input]:p-2">
        {student ? <label>Student <select value={student.id} className="max-w-full" onChange={e=>{choose(e.target.value);accept(false)}}>
          {swimmers.map(s=><option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>)}</select></label> :
          <><input aria-label="First name" placeholder="First name" value={first} onChange={e=>setFirst(e.target.value)}/>
          <input aria-label="Last name" placeholder="Last name" value={last} onChange={e=>setLast(e.target.value)}/>
          <label>Birth date <input type="date" value={dob} onChange={e=>setDob(e.target.value)}/></label></>}
        <input aria-label="Parent email" placeholder="Parent email" type="email" value={email} onChange={e=>setEmail(e.target.value)}/>
        <BookingPolicy accepted={accepted} onChange={accept}/>
        {problem && <AlertMessage>{problem}</AlertMessage>}
        <Button type="button" disabled={busy || !accepted} onClick={()=>void submit()}>{busy?'Enrolling…':'Confirm enrollment'}</Button>
      </fieldset>)}
  </article>
}
