import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { bookingSettings, toggleAcceptance } from '../../lib/api/paypal'
import { setCourseDiscoveryVisibility, setFacilityDiscoveryVisibility } from '../../lib/api/bookingRequests'
import { fetchInstructorLocations, type InstructorLocation } from '../../lib/api/instructorLocations'
import { formatAppError } from '../../lib/errors'

export function BookingControls({course}:{course:string}){
  const {user}=useAuth()
  const [settings,set]=useState<Awaited<ReturnType<typeof bookingSettings>>>()
  const [locations,venues]=useState<InstructorLocation[]>([])
  const [facility,select]=useState('')
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  useEffect(()=>{
    if(!user) return
    let active=true
    void Promise.all([bookingSettings(course),fetchInstructorLocations(user.id)]).then(([data,rows])=>{
      if(active){set(data);venues(rows);select(data.facility_id || '')}
    }).catch(e=>{if(active)fail(formatAppError(e))})
    return ()=>{active=false}
  },[course,user])
  async function update(action:'accept'|'publish'|'hide'){
    if(!settings) return
    wait(true)
    fail('')
    try {
      if(action==='accept') await toggleAcceptance(course,!settings.auto_accept)
      else {
        if(action==='publish' && facility) await setFacilityDiscoveryVisibility(facility,true)
        await setCourseDiscoveryVisibility({courseId:course,isPublic:action==='publish',facilityId:facility || null})
      }
      set(await bookingSettings(course))
    }catch(e){fail(formatAppError(e))}
    finally{wait(false)}
  }
  return <details>
    <summary className="cursor-pointer font-semibold">Booking settings {settings?.is_public?'· Public':''}</summary>
    {settings && <fieldset disabled={busy} className="grid gap-2 py-2">
      <label><input type="checkbox" checked={settings.auto_accept} onChange={()=>void update('accept')}/> Automatically approve linked students</label>
      <p>Publish your instructor profile and list this course first. Publishing sessions makes the selected facility, address and notes public.</p>
      <select aria-label="Booking facility" value={facility} onChange={e=>select(e.target.value)} className="border p-2">
        <option value="">Use course location</option>
        {locations.map(l=><option value={l.id} key={l.id}>{l.name} · {l.address}</option>)}
      </select>
      <button type="button" className="rounded-lg bg-primary p-3 text-white" onClick={()=>void update('publish')}>Publish facility and sessions</button>
      {settings.is_public && <button type="button" onClick={()=>void update('hide')}>Hide course from discovery</button>}
    </fieldset>}
    {error && <p role="alert">{error}</p>}
  </details>
}
