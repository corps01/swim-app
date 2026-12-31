import { useEffect, useState } from 'react'
import { useAppPath } from '../../hooks/useAppPath'
import { bookingSettings } from '../../lib/api/paypal'
import { setCourseDiscoveryVisibility, setFacilityDiscoveryVisibility } from '../../lib/api/bookingRequests'
import { INSTRUCTOR_PUBLIC_PAGE_PATH, instructorCourseWaitlistPath, instructorEditCoursePath } from '../../lib/appNavigation'
import { formatAppError } from '../../lib/errors'
import { formatCalendarDateKey } from '../../lib/timeZone/calendar'
import { AlertMessage, MaterialIcon, Popup } from '../ui'
import { ActionButton as Button } from '../ui/ActionButton'

type Settings = Awaited<ReturnType<typeof bookingSettings>>

/** The first thing that keeps families from finding this course, and where to fix it. */
function blocker(s:Settings,course:string):{text:string;action?:string;path?:string}|null{
  const now=Date.now()
  const rules=instructorCourseWaitlistPath(course)
  if(s.status!=='open') return {text:s.status==='cancelled'?'This course is cancelled.':'This course is not open.',...(s.status==='cancelled'?{action:'Reopen options',path:rules}:{})}
  if(!s.page_published) return {text:s.listed?'Your public page is private. Publish it first.':'Publish your public page with this course on it first.',action:'Open public page',path:INSTRUCTOR_PUBLIC_PAGE_PATH}
  if(!s.listed) return {text:'This course is not on your public page. Add it there first.',action:'Open public page',path:INSTRUCTOR_PUBLIC_PAGE_PATH}
  if(!s.slot_interval_minutes) return {text:'Families book by Session length, and this course uses the whole Session. Choose a Session length first.',action:'Edit schedule',path:instructorEditCoursePath(course,{from:'courses',tab:'schedule'})}
  if(s.price==null) return {text:'This course has no price. Set one first. Enter 0 if it is free.',action:'Set price',path:instructorEditCoursePath(course,{from:'courses',tab:'payment'})}
  if(s.last_day==='none') return {text:'This course has no weekly times.',action:'Edit schedule',path:instructorEditCoursePath(course,{from:'courses',tab:'schedule'})}
  if(s.last_day && s.last_day<formatCalendarDateKey(new Date(),s.timezone)) return {text:'The season has ended.',action:'Edit schedule',path:instructorEditCoursePath(course,{from:'courses',tab:'schedule'})}
  if(s.booking_opens_at && Date.parse(s.booking_opens_at)>now) return {text:`Bookings open ${new Date(s.booking_opens_at).toLocaleString([],{dateStyle:'medium',timeStyle:'short'})}.`,action:'Booking rules',path:rules}
  if(s.booking_closes_at && Date.parse(s.booking_closes_at)<=now) return {text:`Bookings closed ${new Date(s.booking_closes_at).toLocaleString([],{dateStyle:'medium',timeStyle:'short'})}.`,action:'Booking rules',path:rules}
  // Opening to public booking shows the location too, so this only matters once it is on.
  if(s.is_public && s.location_hidden) return {text:`${s.location ?? 'The location'} is hidden from your public pages.`}
  return null
}

export function BookingControls({course}:{course:string}){
  const {navigate}=useAppPath()
  const [settings,set]=useState<Settings>()
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  useEffect(()=>{
    let active=true
    void bookingSettings(course).then(data=>{if(active)set(data)}).catch(e=>{if(active)fail(formatAppError(e))})
    return ()=>{active=false}
  },[course])
  async function update(isPublic:boolean){
    if(!settings) return
    wait(true)
    fail('')
    try {
      if(isPublic && settings.facility_id) await setFacilityDiscoveryVisibility(settings.facility_id,true)
      // Always send the saved location: leaving it out would clear it.
      await setCourseDiscoveryVisibility({courseId:course,isPublic,facilityId:settings.facility_id})
      set(await bookingSettings(course))
    }catch(e){fail(formatAppError(e))}
    finally{wait(false)}
  }
  const blocked=settings && blocker(settings,course)
  const label=!settings ? 'Public booking' : !settings.is_public ? 'Public booking · Off' : blocked ? 'Public booking · Not visible' : 'Public booking · On'
  // Dates pass on their own, so booking can be turned on before they open.
  const canOpen=settings && settings.status==='open' && settings.page_published && settings.listed && settings.slot_interval_minutes && settings.price!=null
  return <Popup title="Public booking" trigger={open => <Button type="button" variant="secondary" className="self-start justify-self-start" leadingIcon={<MaterialIcon name="public" size={18}/>} onClick={open}>{label}</Button>}>
    {settings && <div className="grid gap-4">
      {blocked ? <div className="grid justify-items-start gap-3 rounded-xl bg-slate-100 p-4 text-sm text-slate-900">
        <p>{settings.is_public && <strong className="block">Families can’t find this course.</strong>}{blocked.text}</p>
        {blocked.path && <Button type="button" variant="secondary" onClick={()=>navigate(blocked.path!)}>{blocked.action}</Button>}
        {settings.is_public && !blocked.path && settings.status==='open' && <Button type="button" disabled={busy} onClick={()=>void update(true)}>Show this location</Button>}
      </div> : settings.is_public && <p role="status" className="text-sm font-semibold text-slate-900">Families can find this course and ask for a time.</p>}
      <p className="text-sm text-slate-600">Families send a request, and you accept it in Requests before they can pay.</p>
      <div className="text-sm"><p className="font-semibold text-slate-900">Location</p>
        <p className="text-slate-600">{settings.location || 'Not set'}. Change it in Edit course.{settings.facility_id && !settings.is_public ? ' Opening to public booking also shows this location on your public pages, except details you show only after booking.' : ''}</p></div>
      {(settings.is_public || canOpen) && <div className="flex flex-wrap gap-2">
        {settings.is_public ? <Button type="button" variant="secondary" disabled={busy} onClick={()=>void update(false)}>Turn off public booking</Button>
          : <Button type="button" disabled={busy} onClick={()=>void update(true)}>Open to public booking</Button>}
      </div>}
    </div>}
    {error && <AlertMessage>{error}</AlertMessage>}
  </Popup>
}
