import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'

type SlotPreference = {
  booking_id: string | null; day_of_week: number | null; slot_start_time: string | null
  timezone: string; requested: boolean | null
}
export type ParentWaitlistEntry = SlotPreference & {
 id:string; class_id:string; child_id:string; child_name:string; course_name:string; instructor_name:string; location:string|null;
 status:'waiting'|'offered'; position:number|null; offer_expires_at:string|null; created_at:string
}
export type InstructorWaitlistEntry = SlotPreference & {
 id:string; parent_id:string; child_id:string; child_name:string; parent_name:string; status:'waiting'|'offered'; position:number|null;
 offered_at:string|null; offer_expires_at:string|null; created_at:string
}
export type ParentCourseBooking = { enrollment_id:string;class_id:string;child_id:string;child_name:string;course_name:string;instructor_name:string;location:string|null;schedule_details:string|null;enrollment_status:'active'|'pending'|'inactive';course_status:string;cancellation_cutoff_hours:number;next_session:string|null;timezone?:string }
export type CourseWaitlistSettings = { waitlist_enabled:boolean;course_status:string;booked_count:number;capacity:number|null;booking_opens_at:string|null;booking_closes_at:string|null;cancellation_cutoff_hours:number;age_min:number|null;age_max:number|null }
async function rpc<T>(name:string,args:Record<string,unknown>={}) {
 const {data,error}=await getSupabaseClient().rpc(name,args)
 if(error) throw new Error(formatAppError(error))
 return data as T
}
export async function joinCourseWaitlist(classId:string,childId:string,requestId:string) {
 return rpc<{id:string;status:string;position:number}>('join_course_waitlist',{p_class_id:classId,p_child_id:childId,p_request_id:requestId})
}
export async function fetchMyCourseWaitlist() { return rpc<ParentWaitlistEntry[]>('get_my_course_waitlist_v2') }
export async function leaveCourseWaitlist(id:string) { return rpc<void>('leave_course_waitlist',{p_entry_id:id}) }
export async function acceptCourseWaitlistOffer(id:string) { return rpc<{booking_id?:string;enrollment_id?:string;class_id:string;child_id:string}>('accept_course_waitlist_offer',{p_entry_id:id}) }
export async function declineCourseWaitlistOffer(id:string) { return rpc<void>('decline_course_waitlist_offer',{p_entry_id:id}) }
export async function fetchCourseWaitlist(classId:string) { return rpc<InstructorWaitlistEntry[]>('get_course_waitlist_v2',{p_class_id:classId}) }
export async function manageCourseWaitlist(id:string,action:'promote'|'remove'|'reorder',position?:number) { return rpc<void>('manage_course_waitlist',{p_entry_id:id,p_action:action,p_position:position??null}) }
export async function fetchMyCourseBookings() { return rpc<ParentCourseBooking[]>('get_my_course_bookings') }
export async function cancelCourseBooking(classId:string,childId:string) { return rpc<void>('parent_cancel_course_booking',{p_class_id:classId,p_child_id:childId}) }
export async function fetchCourseWaitlistSettings(classId:string) { const rows=await rpc<CourseWaitlistSettings[]>('get_course_waitlist_settings',{p_class_id:classId}); return rows[0]??null }
export async function setCourseWaitlistEnabled(classId:string,enabled:boolean) { return rpc<void>('set_course_waitlist_enabled',{p_class_id:classId,p_enabled:enabled}) }
export async function setCourseBookingRules(classId:string,opens:string|null,closes:string|null,cutoff:number,ageMin:number|null,ageMax:number|null) { return rpc<void>('set_course_booking_rules',{p_class_id:classId,p_opens:opens,p_closes:closes,p_cutoff:cutoff,p_age_min:ageMin,p_age_max:ageMax}) }
export async function setCourseBookingStatus(classId:string,status:'open'|'cancelled'|'completed') { return rpc<void>('set_course_booking_status',{p_class_id:classId,p_status:status}) }
