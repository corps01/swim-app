import { getSupabaseClient } from '../supabase'
import { formatAppError } from '../errors'

export interface Details {
  studio?:string; instructor?:string; course:string; timezone:string; facility:string; address:string; notes:string
  start:string; end:string; minutes:number; price:number
}
export interface Booking {
  id:string; status:string; payment_status:string; parent_name:string; swimmer_name:string
  waivers_acknowledged:{booking_policy_v1?:boolean}; day_of_week:number; slot_start_time:string; details:Details; course_id:string; instructor_note?:string|null
}
export interface Payment {
  id:string; provider:'paypal'|'stripe'|'square'; booking_request_id:string; receipt_number:string|null; status:string
  gross_amount:number; paypal_fee:number|null; net_amount:number|null; refunded_amount:number
  payer_email?:string; paid_at:string|null; created_at:string; paypal_order_id:string; paypal_capture_id:string; webhook_verified:boolean
  snapshot:Details & {swimmer:string;parent:string;day:number;time:string}
}


export async function bookingLedger(instructor:boolean,user:string,course?:string){
  const db=getSupabaseClient()
  const owner=instructor?'instructor_id':'parent_user_id'
  async function pages<T>(table:string,fields:string){
    const rows:T[]=[]
    for(let start=0;;start+=500){
      let query=db.from(table).select(fields).eq(owner,user)
      if(course) query=query.eq('course_id',course)
      const {data,error}=await query.order('created_at',{ascending:false}).order('id').range(start,start+499)
      if(error) throw new Error(formatAppError(error))
      rows.push(...(data as unknown as T[]))
      if(data.length<500) return rows
    }
  }
  const [bookings,payments]=await Promise.all([
    pages<Booking>('booking_requests','id,status,payment_status,parent_name,swimmer_name,day_of_week,slot_start_time,details,course_id,waivers_acknowledged,instructor_note'),
    course ? Promise.resolve<Payment[]>([]) : pages<Payment>('payments','id,provider,booking_request_id,receipt_number,status,gross_amount,paypal_fee,net_amount,refunded_amount,payer_email,paid_at,created_at,paypal_order_id,paypal_capture_id,webhook_verified,snapshot'),
  ])
  return {bookings,payments}
}

export async function paypalOrder(bookingRequestId:string,merchantId:string|null,orderId?:string){
  const {data,error}=await getSupabaseClient().functions.invoke(orderId?'paypal-capture-order':'paypal-create-order',{body:{bookingRequestId,merchantId,orderId}})
  if(error) throw new Error(formatAppError(error))
  return data as {orderId:string;payment:Payment;retry?:boolean}
}

export async function paypalConfig(bookingRequestId:string){
  const {data,error}=await getSupabaseClient().functions.invoke('paypal-create-order',{body:{config:true,bookingRequestId}})
  if(data?.state==='seller_unavailable') throw new Error('The instructor needs to finish connecting PayPal before checkout.')
  if(error || !data?.clientId) throw new Error('Could not load PayPal test settings. Reload checkout or contact your instructor.')
  return data as {clientId:string;merchantId:string|null;bnCode?:string}
}

export interface SellerConnection {
  state:'setup'|'disconnected'|'pending'|'restricted'|'duplicate'|'connected'|'unavailable'
  merchantId?:string
  url?:string
}
export async function paypalSeller(action:'status'|'start'):Promise<SellerConnection>{
  const {data,error}=await getSupabaseClient().functions.invoke('paypal-seller',{body:{action,consent:action==='start'}})
  if(error || !data?.state) throw new Error('Could not reach PayPal setup.')
  return data
}

export async function acceptBookingPolicy(id:string){
  const {error}=await getSupabaseClient().rpc('accept_booking_policy',{p_booking:id})
  if(error) throw new Error(formatAppError(error))
}

export async function bookingSettings(course:string){
  const {data,error}=await getSupabaseClient().from('classes').select('is_public,facility_id').eq('id',course).single()
  if(error) throw new Error(formatAppError(error))
  return data as {is_public:boolean;facility_id:string|null}
}
