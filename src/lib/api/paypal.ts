import { getSupabaseClient } from '../supabase'
import { formatAppError } from '../errors'

export interface Details {
  course:string; timezone:string; facility:string; address:string; notes:string
  start:string; end:string; minutes:number; price:number
}
export interface Booking {
  id:string; status:string; payment_status:string; parent_name:string; swimmer_name:string
  waivers_acknowledged:{booking_policy_v1?:boolean}; day_of_week:number; slot_start_time:string; details:Details; course_id:string
}
export interface Payment {
  id:string; booking_request_id:string; receipt_number:string|null; status:string
  gross_amount:number; paypal_fee:number|null; net_amount:number|null; refunded_amount:number
  paid_at:string|null; created_at:string; paypal_order_id:string; paypal_capture_id:string; webhook_verified:boolean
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
    pages<Booking>('booking_requests','id,status,payment_status,parent_name,swimmer_name,day_of_week,slot_start_time,details,course_id,waivers_acknowledged'),
    course ? Promise.resolve<Payment[]>([]) : pages<Payment>('payments','id,booking_request_id,receipt_number,status,gross_amount,paypal_fee,net_amount,refunded_amount,paid_at,created_at,paypal_order_id,paypal_capture_id,webhook_verified,snapshot'),
  ])
  return {bookings,payments}
}

export async function paypalOrder(bookingRequestId:string,orderId?:string){
  const {data,error}=await getSupabaseClient().functions.invoke(orderId?'paypal-capture-order':'paypal-create-order',{body:{bookingRequestId,orderId}})
  if(error) throw new Error(formatAppError(error))
  return data as {orderId:string;payment:Payment;retry?:boolean}
}

export async function paypalClientId():Promise<string>{
  const {data,error}=await getSupabaseClient().functions.invoke('paypal-create-order',{body:{config:true}})
  if(error || !data?.clientId) throw new Error('Sandbox checkout is unavailable. Refresh to try again.')
  return data.clientId
}

export async function acceptBookingPolicy(id:string){
  const {error}=await getSupabaseClient().rpc('accept_booking_policy',{p_booking:id})
  if(error) throw new Error(formatAppError(error))
}

export async function bookingSettings(course:string){
  const {data,error}=await getSupabaseClient().from('classes').select('auto_accept,is_public,facility_id').eq('id',course).single()
  if(error) throw new Error(formatAppError(error))
  return data as {auto_accept:boolean;is_public:boolean;facility_id:string|null}
}
export async function toggleAcceptance(course:string,enabled:boolean){
  const {error}=await getSupabaseClient().rpc('set_booking_auto_accept',{p_course:course,p_enabled:enabled})
  if(error) throw new Error(formatAppError(error))
}
