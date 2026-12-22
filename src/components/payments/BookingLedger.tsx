import { SkeletonRows } from '../ui/LoadingSkeleton'
import { FamilyPayments } from './FamilyPayments'
import { InstructorRevenue } from './InstructorRevenue'
import { useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { PARENT_WAITLIST_PATH } from '../../lib/appNavigation'
import { useAppPath } from '../../hooks/useAppPath'
import { watchBookings } from '../../lib/api/bookingRequests'
import { BookingPolicy } from './BookingPolicy'
import { acceptBookingPolicy, bookingLedger, type Booking, type Payment } from '../../lib/api/paypal'
import { addMinutesToClock, formatTimeRange12h, weekdayLong } from '../../lib/courseSchedule'
import { formatAppError } from '../../lib/errors'
import { PayPalButton } from './PayPalButton'

const usd=(value:number|null)=>value==null?'—':'$'+Number(value).toFixed(2)
const date=(value:string)=>new Date(value).toLocaleString()
const time=(day:number,start:string,minutes:number)=>weekdayLong(day)+' '+formatTimeRange12h(start,addMinutesToClock(start,minutes) || start)
const schedule=(b:Booking)=>[b.details.course,time(b.day_of_week,b.slot_start_time,b.details.minutes),b.details.timezone,b.details.facility,b.details.address].filter(Boolean).join(' · ')
const accepted=(b:Booking)=>['approved','enrolled'].includes(b.status)
const due=(b:Booking)=>accepted(b) && !['paid','refunded'].includes(b.payment_status) && b.details.price>0
const primary='rounded-lg bg-primary px-4 py-3 font-semibold text-white'

function Receipt({payment:p}:{payment:Payment}){
  const s=p.snapshot
  return <article id="paypal-receipt" className="grid gap-2 break-words bg-surface p-4">
    <style>{'@media print { body * {visibility:hidden} #paypal-receipt,#paypal-receipt * {visibility:visible} #paypal-receipt {position:absolute;inset:0;display:block} #paypal-receipt button {display:none} }'}</style>
    <h2 className="text-lg font-bold">Receipt #{p.receipt_number}</h2>
    <p>Payment date and time · {p.paid_at && date(p.paid_at)}</p>
    <p>Parent · {s.parent}</p><p>Student · {s.swimmer}</p>
    {s.instructor && <p>{[s.instructor,s.studio].filter(Boolean).join(' · ')}</p>}
    {p.payer_email && <p>PayPal payer · {p.payer_email}</p>}
    <p>{s.course} · {time(s.day,s.time,s.minutes)} · {s.timezone}</p>
    <p>{s.start} – {s.end || 'ongoing'}</p><p>{s.facility} · {s.address}</p>
    <p>PayPal order ID · {p.paypal_order_id}</p><p>PayPal capture ID · {p.paypal_capture_id}</p>
    <p>Webhook · {p.webhook_verified?'Verified':'Awaiting verification'}</p>
    <strong>Amount paid · {usd(p.gross_amount)} USD · {p.status}</strong>
    {p.refunded_amount>0 && <p>Refunded · {usd(p.refunded_amount)}</p>}
    <button className={primary} onClick={()=>window.print()}>Print / Save PDF Receipt</button>
  </article>
}

function PolicyReview({booking,reload}:{booking:string;reload:()=>void}){
  const [accepted,set]=useState(false)
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  return <>
    <BookingPolicy accepted={accepted} onChange={set}/>
    {error && <p role="alert">{error}</p>}
    <button className={primary} disabled={!accepted || busy} onClick={async()=>{
      wait(true)
      try {await acceptBookingPolicy(booking);reload()}
      catch(e){fail(formatAppError(e))}
      finally{wait(false)}
    }}>Continue to PayPal</button>
  </>
}

export function BookingLedger({course,plans,onRefresh}:{course?:string;plans?:ReactNode;onRefresh?:()=>void}){
  const {user,isInstructor}=useAuth()
  const {navigate,pathname,search}=useAppPath()
  const params=new URLSearchParams(search)
  const focus=params.get('booking')
  const receipt=params.get('receipt')
  const [result,set]=useState<Awaited<ReturnType<typeof bookingLedger>>>()
  const [error,fail]=useState('')
  const [updated,setUpdated]=useState<Date>()
  const [completedVersion, setCompletedVersion] = useState<number>()
  const [version,refresh]=useState(0)
  const refreshing = completedVersion !== version
  const [instant,save]=useState<Payment>()
  useEffect(()=>{
    if(focus || receipt) window.scrollTo(0,0)
  },[focus,receipt])
  useEffect(()=>{
    if(user?.id) return watchBookings(user.id,isInstructor,()=>refresh(v=>v+1))
  },[user?.id,isInstructor])
  useEffect(()=>{
    if(!user) return
    let current=true
    const reload=()=>refresh(v=>v+1)
    window.addEventListener('focus',reload)
    void bookingLedger(isInstructor,user.id,course).then(data=>{if(current){set(data);setUpdated(new Date());setCompletedVersion(version);fail('')}}).catch(e=>{if(current)fail(formatAppError(e))})
    return ()=>{current=false;window.removeEventListener('focus',reload)}
  },[user,isInstructor,course,version,focus,receipt])
  function show(key?:string,value?:string){
    params.delete('booking')
    params.delete('receipt')
    if(key && value)params.set(key,value)
    navigate(pathname+(params.size?'?'+params:''))
  }
  if(error && !(receipt && instant?.id===receipt)) return <><div role="alert">{error} <button className="underline" onClick={()=>refresh(v=>v+1)}>Retry bookings</button></div>{plans}</>
  if(!result) return <SkeletonRows count={3} label="Loading bookings…" />
  const {bookings,payments}=result
  const selected=payments.find(p=>p.receipt_number && (receipt ? p.id===receipt : p.booking_request_id===focus)) ?? (instant?.id===receipt?instant:undefined)
  if((receipt || selected) && !course) return <section className="mx-auto w-full min-w-0 max-w-xl">
    <div className="flex flex-wrap justify-between gap-2">
      <button className="min-h-11 underline" onClick={()=>show()}>Back to payments</button>
      <button className="min-h-11 underline" onClick={()=>refresh(v=>v+1)}>Refresh status</button>
    </div>
    {selected?<Receipt payment={selected}/>:<p>Receipt unavailable.</p>}</section>
  if(course){
    const groups=new Map<string,Booking[]>()
    for(const b of bookings.filter(b=>accepted(b)&&b.payment_status!=='refunded')){
      const key=schedule(b)
      groups.set(key,[...(groups.get(key) || []),b])
    }
    return <>{[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([key,rows])=><section key={key} className="border-b py-2">
      <h3 className="font-semibold">{key}</h3>
      {rows.map(b=><p key={b.id}>{b.swimmer_name} · {b.payment_status==='paid'?'Paid':b.details.price===0?'Free':'Awaiting payment'}</p>)}
    </section>)}</>
  }
  if(isInstructor) return <InstructorRevenue bookings={bookings} payments={payments} open={id=>show('receipt',id)}
    plans={plans} updated={updated} refreshing={refreshing} refresh={()=>{refresh(v=>v+1);onRefresh?.()}}/>
  if(plans && !focus) return <FamilyPayments bookings={bookings} payments={payments} open={show}
    plans={plans} updated={updated} refreshing={refreshing} refresh={()=>{refresh(v=>v+1);onRefresh?.()}}/>
  const visible=focus ? bookings.filter(b=>b.id===focus) : bookings
  return <section className="grid min-w-0 gap-3 overflow-x-hidden py-4">
    {focus && <button className="min-h-11 justify-self-start underline" onClick={()=>show()}>All payments</button>}
    {focus && !visible.length && <p>Booking unavailable for this account.</p>}
    <h2 className="text-lg font-bold">Course bookings</h2>
    <button className="justify-self-start underline" onClick={()=>refresh(v=>v+1)}>Refresh</button>
    {visible.map(b=>{
        const paid=payments.find(p=>p.booking_request_id===b.id && p.receipt_number)
        const processing=payments.some(p=>p.booking_request_id===b.id && p.status==='pending' && p.paypal_capture_id)
        return <article key={b.id} className="grid min-w-0 gap-3 break-words rounded-xl border bg-white p-4 text-[#0B2545]">
          <h3 className="font-bold">{b.swimmer_name} · {b.details.instructor}</h3>
          <p>{schedule(b)}</p><p>{b.details.start} – {b.details.end || 'ongoing'} · {b.details.notes}</p>
          {b.status==='waitlisted' && <div role="status" className="rounded-lg bg-sky-50 p-3">This time filled. You’re on the waitlist. <button className="min-h-11 font-semibold underline" onClick={()=>navigate(PARENT_WAITLIST_PATH)}>Check offers</button></div>}
          {b.status==='pending_review' && <p role="status" className="rounded-lg bg-[#EFF8FF] p-3">Request received. Waiting for instructor approval. Nothing has been charged.</p>}
          {b.status==='declined' && <p role="status">Booking closed. Choose another time to request a new booking.</p>}
          {accepted(b) && <strong role="status">{b.payment_status==='refunded'?'Refunded':b.payment_status==='paid'?'Paid':
            b.details.price===0?'Accepted · Free':processing?'PayPal is processing this payment. Refresh to check status.':
            b.payment_status==='failed'?'Payment failed. Please try again.':'Accepted! Complete payment below to lock in your spot'}</strong>}
          {paid?<button className={primary} onClick={()=>show('receipt',paid.id)}>View Receipt</button> :
            due(b) && !processing && (focus===b.id ? <>
              <p>Booking total · {usd(b.details.price)} USD</p>
              <p>PayPal sandbox · No real money will be transferred.</p>
              {b.waivers_acknowledged?.booking_policy_v1 === true
                ? <PayPalButton booking={b.id} onPaid={p=>{save(p);show('receipt',p.id)}}/>
                : <PolicyReview booking={b.id} reload={()=>refresh(v=>v+1)}/>}
            </>:<button className={primary} onClick={()=>show('booking',b.id)}>Pay Now · {usd(b.details.price)}</button>)}
        </article>
      })}
  </section>
}
