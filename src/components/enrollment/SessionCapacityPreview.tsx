import { useEffect, useState } from 'react'
import { fetchSlotAvailability, type SlotAvailability } from '../../lib/api/courseSlots'
import { formatTime12h, formatSlotAssignmentsCondensed, weekdayShort } from '../../lib/courseSchedule'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { AlertMessage } from '../ui'
import { ActionButton as Button } from '../ui/ActionButton'
export function SessionCapacityPreview({ code, selected, onSelect, refreshKey = 0, onRefresh }: { code: string; selected: string|null; onSelect: (value: string|null)=>void; refreshKey?: number; onRefresh?: ()=>void }) {
 const [rows,setRows]=useState<SlotAvailability[]|null>(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0)
 const request = JSON.stringify([code, attempt, refreshKey])
 const [previousRequest, setPreviousRequest] = useState(request)
 if (previousRequest !== request) {
   setPreviousRequest(request)
   setRows(null)
   setError('')
 }
 useEffect(()=>{let active=true;void fetchSlotAvailability(code).then(data=>{if(active)setRows(data)}).catch(e=>{if(active)setError(formatAppError(e))});return()=>{active=false}},[code,attempt,refreshKey])
 const starts = [...new Set(rows?.map(row => row.start) ?? [])].sort()
 return (
   <section className="flat-section">
     <h3 className="font-bold text-slate-900">Weekly session times</h3>
     <Button type="button" variant="ghost" onClick={() => { setAttempt(n => n+1); onRefresh?.() }}>
       Refresh availability
     </Button>
     {error ? (
       <>
         <AlertMessage>{parentErrorMessage(error)}</AlertMessage>
         <Button type="button" variant="secondary" onClick={() => setAttempt(n => n+1)}>Retry availability</Button>
       </>
     ) : !rows ? (
       <p role="status" className="mt-3 min-h-56 text-sm text-slate-600">Checking availability…</p>
     ) : !starts.length ? (
       <p className="mt-2 text-sm text-slate-600">Your instructor will confirm the schedule.</p>
     ) : (
       <div className="loaded-content mt-3 flex max-h-56 flex-col gap-2 overflow-y-auto pr-1" tabIndex={0} role="group" aria-label="Available weekly times">
         <p className="text-sm text-slate-600">Choose one time for all its open weekdays. Full days are excluded. We’ll check availability again when you enroll.</p>
         {starts.map(start => {
           const cells = rows.filter(row => row.start === start)
           const open = cells.filter(row => row.remaining > 0)
           const pattern = formatSlotAssignmentsCondensed(
             open.map(row => ({ dayOfWeek: row.day, slotStartTime: start })),
             cells[0].duration,
           )
           return (
             <button type="button" key={start} disabled={!open.length} onClick={() => onSelect(start)}
               aria-pressed={selected === start}
               className={`min-h-11 shrink-0 rounded-lg border p-3 text-left text-sm disabled:opacity-60 ${selected === start ? 'border-sky-800 bg-sky-50' : 'border-slate-200 bg-white'}`}>
               <strong>{pattern ?? `${formatTime12h(start)} · Full`}</strong>
               <span className="mt-1 block text-slate-600">
                 {cells.map(c => `${weekdayShort(c.day)}: ${c.remaining > 0 ? c.remaining + '/' + c.capacity + ' open' : 'Full'}`).join(' · ')}
               </span>
             </button>
           )
         })}
       </div>
     )}
     {selected && <Button type="button" variant="ghost" onClick={() => onSelect(null)}>Ask instructor to assign a time later</Button>}
   </section>
 )
}
