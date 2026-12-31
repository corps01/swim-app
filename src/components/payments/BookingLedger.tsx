import { useStudentWords } from '../../contexts/useStudentWords'
import { SkeletonRows } from '../ui/LoadingSkeleton'
import { FamilyPayments } from './FamilyPayments'
import { InstructorRevenue } from './InstructorRevenue'
import { useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { bookingPaymentPath, PARENT_BOOKINGS_PATH, PARENT_WAITLIST_PATH, parentEnrollPath } from '../../lib/appNavigation'
import { bookingPriceLabel, closedBooking, defaultDocumentSettings, money, type DocumentSettings } from '../../lib/billing'
import { documentBusiness } from '../../lib/paymentDocument'
import { fetchDocumentSettings, receiptAssetUrl } from '../../lib/api/billing'
import { fetchInstructorBranding } from '../../lib/api/branding'
import { formatDateOnlyForDisplay } from '../../lib/dateOnly'
import { AlertMessage, Badge, EmptyState, MaterialIcon, type BadgeTone } from '../ui'
import { ActionButton as Button } from '../ui/ActionButton'
import { useAppPath } from '../../hooks/useAppPath'
import { watchBookings, withdrawBookingRequest } from '../../lib/api/bookingRequests'
import { BookingPolicy } from './BookingPolicy'
import { acceptBookingPolicy, bookingLedger, type Booking, type Payment } from '../../lib/api/paypal'
import { placeLabel } from '../../lib/directions'
import { addMinutesToClock, formatTimeRange12h, weekdayLong } from '../../lib/courseSchedule'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { PAYMENTS_DEMO } from '../../lib/paymentMode'
import { CheckoutOptions } from './CheckoutOptions'
import { providerName } from '../../lib/api/checkout'

const usd=(value:number|null)=>value==null?'—':money(value,'USD')
const time=(day:number,start:string,minutes:number)=>weekdayLong(day)+'s · '+formatTimeRange12h(start,addMinutesToClock(start,minutes) || start)
const season=(start:string,end:string)=>start?formatDateOnlyForDisplay(start)+(end?' – '+formatDateOnlyForDisplay(end):' · Ongoing'):''
const schedule=(b:Booking)=>[b.details.course,time(b.day_of_week,b.slot_start_time,b.details.minutes),b.details.facility].filter(Boolean).join(' · ')
const accepted=(b:Booking)=>['approved','enrolled'].includes(b.status)
const settled=(b:Booking)=>accepted(b) && (b.details.price===0 || ['paid','refunded'].includes(b.payment_status))
const due=(b:Booking)=>accepted(b) && !['paid','refunded'].includes(b.payment_status) && b.details.price>0

type Letterhead={settings:DocumentSettings;logo:string|null}&ReturnType<typeof documentBusiness>

/** The instructor's receipt design. A receipt still shows its payment when this cannot be read. */
async function loadLetterhead(instructor:string,fallbackName:string):Promise<Letterhead>{
  const [settings,branding]=await Promise.all([fetchDocumentSettings(instructor),fetchInstructorBranding(instructor,fallbackName)])
  const own=settings.showLogo&&settings.logoPath?await receiptAssetUrl(settings.logoPath):null
  return {...documentBusiness(settings,branding),settings,logo:settings.showLogo?own??branding.logoUrl:null}
}

function Receipt({payment:p}:{payment:Payment}){
  const words = useStudentWords()
  const s=p.snapshot
  const [head,setHead]=useState<Letterhead>()
  const instructor=p.instructor_id, from=s.studio || s.instructor || ''
  useEffect(()=>{
    let current=true
    if(instructor) loadLetterhead(instructor,from).then(value=>{if(current)setHead(value)}).catch(()=>undefined)
    return ()=>{current=false}
  },[instructor,from])
  const {contact,footer,showFooter}=head?.settings ?? defaultDocumentSettings
  const rows:[string,ReactNode][]=[
    ['Paid',p.paid_at && new Date(p.paid_at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})],
    [words.One,s.swimmer],
    ['Paid by',s.parent],
    ['Instructor',[s.instructor,s.studio].filter(Boolean).join(' · ')],
    ['Course',s.course],
    ['Weekly time',time(s.day,s.time,s.minutes)],
    ['Season',season(s.start,s.end)],
    ['Location',placeLabel(s.facility,s.address)],
    ['Paid with',providerName(p.provider)],
    [p.provider==='paypal'?'PayPal account':'Email',p.payer_email],
    ['Reference',p.paypal_capture_id],
    ['Refunded',p.refunded_amount>0 && usd(p.refunded_amount)],
  ]
  return <article id="paypal-receipt" className="grid gap-4 break-words">
    <style>{'@media print { body * {visibility:hidden} #paypal-receipt,#paypal-receipt * {visibility:visible} #paypal-receipt {position:absolute;inset:0;display:block} #paypal-receipt button {display:none} }'}</style>
    {head?.businessName && <div className="flex flex-wrap items-start gap-4 text-sm">
      {head.logo && <img src={head.logo} alt="Business logo" className="h-16 max-w-40 object-contain" onError={e=>{e.currentTarget.hidden=true}}/>}
      <div className="min-w-0"><p className="text-base font-bold">{head.businessName}</p>
        {[...head.address,...head.contacts,head.taxId].filter(Boolean).map((line,i)=><p key={i} className="text-on-surface-variant">{line}</p>)}</div>
    </div>}
    <header className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="text-lg font-bold">{PAYMENTS_DEMO ? 'Test receipt' : 'Receipt'} {p.receipt_number}</h2>
      <strong className="text-2xl tabular-nums">{usd(p.gross_amount)}</strong>
    </header>
    <dl className="divide-y divide-border text-sm">
      {rows.filter(([,value])=>value).map(([label,value])=><div key={label} className="flex justify-between gap-4 py-2.5">
        <dt className="shrink-0 text-on-surface-variant">{label}</dt><dd className="min-w-0 break-words text-right font-semibold">{value}</dd>
      </div>)}
    </dl>
    {contact && <p className="whitespace-pre-wrap text-sm">{contact}</p>}
    {showFooter && footer && <p className="whitespace-pre-wrap text-xs text-on-surface-variant">{footer}</p>}
    <Button leadingIcon={<MaterialIcon name="print" size={18}/>} onClick={()=>window.print()}>Print or save as PDF</Button>
  </article>
}

function WithdrawRequest({booking,reload}:{booking:string;reload:()=>void}){
  const [asking,ask]=useState(false)
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  return <div className="grid justify-items-start gap-2">
    {error && <AlertMessage>{error}</AlertMessage>}
    {asking ? <>
      <p className="text-sm">Withdraw this request? You can send another one later.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" disabled={busy} onClick={()=>ask(false)}>Keep request</Button>
        <Button className="!bg-red-600 hover:!bg-red-700" disabled={busy} onClick={async()=>{
          wait(true);fail('')
          try {await withdrawBookingRequest(booking)}
          catch(e){fail(parentErrorMessage(formatAppError(e)))}
          // The instructor may have answered first, so show the latest either way.
          finally{wait(false);reload()}
        }}>{busy?'Withdrawing…':'Withdraw request'}</Button>
      </div>
    </> : <Button variant="secondary" onClick={()=>ask(true)}>Withdraw request</Button>}
  </div>
}

function PolicyReview({booking,reload}:{booking:string;reload:()=>void}){
  const [accepted,set]=useState(false)
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  return <>
    <BookingPolicy accepted={accepted} onChange={set}/>
    {error && <AlertMessage>{error}</AlertMessage>}
    <Button disabled={!accepted || busy} onClick={async()=>{
      wait(true)
      try {await acceptBookingPolicy(booking);reload()}
      catch(e){fail(formatAppError(e))}
      finally{wait(false)}
    }}>Continue to payment</Button>
  </>
}

export function BookingLedger({course,plans,openOnly=false,onRefresh,plansLoading,children}:{course?:string;plans?:ReactNode;/** Requests that still need an answer or a payment. */openOnly?:boolean;onRefresh?:()=>void;plansLoading?:boolean;children?:ReactNode}){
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
    params.delete('checkout')
    if(key && value)params.set(key,value)
    navigate(pathname+(params.size?'?'+params:''))
  }
  if(error && !(receipt && instant?.id===receipt)) return <><div className="grid justify-items-start gap-2"><AlertMessage>{isInstructor ? error : parentErrorMessage(error)}</AlertMessage><Button variant="secondary" onClick={()=>refresh(v=>v+1)}>Try again</Button></div>{plans}{children}</>
  if(!result || plansLoading) return <SkeletonRows count={5} label="Loading payments…" />
  const {bookings,payments}=result
  const selected=payments.find(p=>p.receipt_number && (receipt ? p.id===receipt : p.booking_request_id===focus)) ?? (instant?.id===receipt?instant:undefined)
  if((receipt || selected) && !course) return <section className="mx-auto grid w-full min-w-0 max-w-xl gap-3 py-4">
    <Button variant="ghost" className="justify-self-start" leadingIcon={<MaterialIcon name="arrow_back" size={18}/>} onClick={()=>show()}>All payments</Button>
    {selected?<Receipt payment={selected}/>:<EmptyState icon="receipt_long" title="Receipt unavailable" description="It may belong to another account."/>}</section>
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
  if(isInstructor) return <>
    <InstructorRevenue bookings={bookings} payments={payments} open={id=>show('receipt',id)}
      plans={plans} updated={updated} refreshing={refreshing} refresh={()=>{refresh(v=>v+1);onRefresh?.()}}/>
    {children}
  </>
  if(plans && !focus) return <>
    <FamilyPayments bookings={bookings} payments={payments} open={show}
      plans={plans} updated={updated} refreshing={refreshing} refresh={()=>{refresh(v=>v+1);onRefresh?.()}}/>
    {children}
  </>
  const visible=focus ? bookings.filter(b=>b.id===focus) : openOnly ? bookings.filter(b=>!settled(b)&&b.status!=='declined') : bookings
  if(openOnly && !visible.length) return null
  return <section className={'grid w-full min-w-0 gap-3 '+(focus?'mx-auto max-w-xl py-4':'')} aria-label="Booking requests">
    <div className="flex flex-wrap items-center justify-between gap-2">
      {focus ? <Button variant="ghost" leadingIcon={<MaterialIcon name="arrow_back" size={18}/>} onClick={()=>show()}>All payments</Button> : <h2 className="text-base font-bold">Requests</h2>}
      <Button variant="ghost" className="-mr-3 shrink-0" disabled={refreshing} leadingIcon={<MaterialIcon name="refresh" size={18}/>} onClick={()=>refresh(v=>v+1)}>{refreshing?'Refreshing…':'Refresh'}</Button>
    </div>
    {focus && !visible.length && <EmptyState icon="event_busy" title="Booking unavailable" description="It may belong to another account."/>}
    {visible.map(b=>{
        const paid=payments.find(p=>p.booking_request_id===b.id && p.receipt_number)
        const processing=payments.some(p=>p.booking_request_id===b.id && p.status==='pending' && p.paypal_capture_id)
        const closed=b.status==='declined'
        const ending=closedBooking(b.instructor_note)
        const [tone,label,help]:[BadgeTone,string,string]=
          b.status==='waitlisted'?['primary','On the waitlist','This time filled before your request was approved. If a place opens, we’ll ask if you still want it.']
          :b.status==='pending_review'?['warning','Waiting for approval','Your instructor has the request. We’ll let you know when they answer. Nothing has been charged.']
          :closed&&paid?['neutral',b.payment_status==='refunded'?'Refunded':'Ended',(ending.label==='Ended'?ending.text:'This booking has ended.')+' Your receipt is still here.']
          :closed?['neutral',ending.label,ending.text]
          :b.payment_status==='refunded'?['neutral','Refunded','This payment was refunded.']
          :b.payment_status==='paid'?['success','Confirmed','The place is booked and paid.']
          :b.details.price===0?['success','Confirmed','The place is booked. There is nothing to pay.']
          :processing?['primary','Payment processing','This payment is still being confirmed. Refresh in a moment before trying again.']
          :b.payment_status==='failed'?['danger','Payment failed','The payment didn’t go through. You can try again.']
          :['success','Approved','The place is yours. Pay now to finish the booking.']
        return <article key={b.id} className="flat-section grid min-w-0 gap-4 break-words">
          <header className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0"><h3 className="text-lg font-bold">{b.details.course}</h3>
              <p className="text-sm text-on-surface-variant">{b.swimmer_name}{b.details.instructor && ' with '+b.details.instructor}</p></div>
            <Badge tone={tone}>{label}</Badge>
          </header>
          <dl className="grid gap-2 text-sm">
            <div><dt className="text-on-surface-variant">Weekly time</dt><dd className="font-semibold">{time(b.day_of_week,b.slot_start_time,b.details.minutes)}</dd></div>
            {b.details.start && <div><dt className="text-on-surface-variant">Season</dt><dd className="font-semibold">{season(b.details.start,b.details.end)}</dd></div>}
            {(b.details.facility || b.details.address) && <div><dt className="text-on-surface-variant">Location</dt><dd className="font-semibold">{placeLabel(b.details.facility,b.details.address)}</dd></div>}
            {b.details.price>0 && <div><dt className="text-on-surface-variant">Booking price</dt><dd className="font-semibold tabular-nums">{bookingPriceLabel(b.details.price,'USD')}</dd></div>}
          </dl>
          <p role="status" className="rounded-xl bg-aqua-mist p-3 text-sm">{help}</p>
          {b.status==='waitlisted' && <Button variant="secondary" onClick={()=>navigate(PARENT_WAITLIST_PATH)}>View my waitlists</Button>}
          {b.status==='pending_review' && <WithdrawRequest booking={b.id} reload={()=>refresh(v=>v+1)}/>}
          {closed && <Button variant="secondary" onClick={()=>navigate(parentEnrollPath())}>Choose another time</Button>}
          {paid?<Button variant="secondary" onClick={()=>show('receipt',paid.id)}>View receipt</Button> :
            due(b) && !processing && (focus===b.id ? <>
              {b.waivers_acknowledged?.booking_policy_v1 === true
                ? <CheckoutOptions booking={b.id} onPaid={p=>{save(p);show('receipt',p.id)}}/>
                : <PolicyReview booking={b.id} reload={()=>refresh(v=>v+1)}/>}
            </>:<Button onClick={()=>navigate(bookingPaymentPath(b.id))}>Pay now · {usd(b.details.price)}</Button>)}
          {focus && !closed && <Button variant="ghost" onClick={()=>navigate(PARENT_BOOKINGS_PATH)}>See all my bookings</Button>}
        </article>
      })}
  </section>
}
