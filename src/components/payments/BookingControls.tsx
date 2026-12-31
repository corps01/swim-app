import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { bookingSettings } from '../../lib/api/paypal'
import { setCourseDiscoveryVisibility, setFacilityDiscoveryVisibility } from '../../lib/api/bookingRequests'
import { fetchInstructorLocations, type InstructorLocation } from '../../lib/api/instructorLocations'
import { formatAppError } from '../../lib/errors'
import { AlertMessage, Field, MaterialIcon, Popup } from '../ui'
import { ActionButton as Button } from '../ui/ActionButton'
import { controlClass } from '../ui/styles'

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
  async function update(action:'publish'|'hide'){
    if(!settings) return
    wait(true)
    fail('')
    try {
      if(action==='publish' && facility) await setFacilityDiscoveryVisibility(facility,true)
      await setCourseDiscoveryVisibility({courseId:course,isPublic:action==='publish',facilityId:facility || null})
      set(await bookingSettings(course))
    }catch(e){fail(formatAppError(e))}
    finally{wait(false)}
  }
  return <Popup title="Public booking" trigger={open => <Button type="button" variant="secondary" className="self-start justify-self-start" leadingIcon={<MaterialIcon name="public" size={18}/>} onClick={open}>{settings?.is_public ? 'Public booking · On' : 'Public booking · Off'}</Button>}>
    {settings && <fieldset disabled={busy} className="grid gap-4">
      <p className="text-sm text-slate-600">Families send a request and you accept it on your calendar before they can pay. Your instructor profile must be published first. The location becomes public, except details you show only after booking.</p>
      <Field id="booking-facility" label="Booking location">
        <select id="booking-facility" value={facility} onChange={e=>select(e.target.value)} className={controlClass}>
          <option value="">Use course location</option>
          {locations.map(l=><option value={l.id} key={l.id}>{[l.name,l.address].filter(Boolean).join(' · ')}</option>)}
        </select>
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={()=>void update('publish')}>{settings.is_public?'Update public booking':'Open to public booking'}</Button>
        {settings.is_public && <Button type="button" variant="secondary" disabled={busy} onClick={()=>void update('hide')}>Hide from discovery</Button>}
      </div>
    </fieldset>}
    {error && <AlertMessage>{error}</AlertMessage>}
  </Popup>
}
