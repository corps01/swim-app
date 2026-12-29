import { useEffect, useState } from 'react'
import { ParentShell } from '../../components/navigation/ParentShell'
import { AlertMessage } from '../../components/ui'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { useAppPath } from '../../hooks/useAppPath'
import { familyLists, leaveList, saveList, type FamilyList } from '../../lib/api/openingAlerts'
import { familyWaitlistPath, NOTIFICATION_SETTINGS_PATH, PARENT_COURSES_PATH, PARENT_WAITLIST_PATH } from '../../lib/appNavigation'
import { ISO_WEEKDAYS, weekdayListLabel } from '../../lib/courseSchedule'
import { publicAppOrigin } from '../../lib/env'
import { formatAppError } from '../../lib/errors'

const card = 'grid min-w-0 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5'
const choice = 'min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-semibold aria-pressed:border-sky-800 aria-pressed:bg-sky-50 aria-pressed:text-sky-900'
function toggle<T>(values: T[], value: T) {
  return values.includes(value) ? values.filter(item => item !== value) : [...values,value]
}

function useLists(teacher?: string) {
  const [lists,setLists] = useState<FamilyList[]>()
  const [failed,setFailed] = useState(false)
  const [attempt,setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    void familyLists(teacher).then(data => { if (active) setLists(data) })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  },[teacher,attempt])
  const retry = () => { setFailed(false); setAttempt(n => n+1) }
  return {lists, status: failed ? <div role="alert">Couldn’t load instructor waitlists. <Button variant="ghost" onClick={retry}>Retry</Button></div>
    : !lists ? <p role="status">Loading instructor waitlists…</p> : null}
}

export function MyInstructorLists() {
  const {navigate} = useAppPath()
  const {lists,status} = useLists()
  if (status || !lists?.length) return status
  return <section className={card}>
    <h2 className="font-bold">Instructor opening alerts</h2>
    {lists.map(list => list.joined && <button key={list.id} type="button"
      onClick={() => navigate(familyWaitlistPath(list.id))}
      className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-t border-slate-100 py-3 text-left">
      <span><strong>{list.name}</strong><span className="block text-sm text-slate-600">
        {list.published ? weekdayListLabel(list.days) : 'Waitlist paused'}
      </span></span>
      <span className="text-sm font-semibold text-sky-800">Manage alerts</span>
    </button>)}
  </section>
}

export default function FamilyOpeningPreferences({teacher}: {teacher: string}) {
  const {navigate, goBack} = useAppPath()
  const {lists,status} = useLists(teacher)
  return <ParentShell activePath={PARENT_COURSES_PATH} onNavigate={navigate}
    screenTitle="Instructor waitlist" onBack={() => goBack(PARENT_WAITLIST_PATH)}>
    <div className="mx-auto grid max-w-2xl gap-4 py-5 text-ocean-navy">
      {status ?? (lists?.[0] ? <PreferenceForm list={lists[0]} /> :
        <AlertMessage>This waitlist isn’t available. Ask your instructor for their current link.</AlertMessage>)}
    </div>
  </ParentShell>
}

function PreferenceForm({list}: {list: FamilyList}) {
  const {navigate} = useAppPath()
  const [locations,setLocations] = useState(list.joined ? list.locations : [])
  const [days,setDays] = useState(list.joined ? list.days : ISO_WEEKDAYS.map(day => day.value))
  const [windows,setWindows] = useState(list.joined ? list.windows : [{start:'',end:''}])
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [confirm,setConfirm] = useState(false)
  const [saved,setSaved] = useState(false)
  const [shareNote,setShareNote] = useState('')
  const link = new URL(familyWaitlistPath(list.id), publicAppOrigin()).href
  const missing = locations.filter(id => !list.choices.some(choice => choice.id === id))
  async function submit(leave: boolean) {
    if (busy) return
    setError('')
    if (!leave && (!days.length || missing.length || windows.some(w => !w.start || !w.end || w.start >= w.end))) {
      setError('Check your locations, select at least one day and enter a valid start and end for each time window.')
      return
    }
    setBusy(true)
    try {
      if (leave) {
        await leaveList(list.id)
        navigate(PARENT_WAITLIST_PATH)
      } else {
        await saveList(list.id,{locations,days:[...days].sort(),windows})
        setSaved(true)
      }
    } catch (e) { setError(formatAppError(e)) }
    finally { setBusy(false) }
  }
  if (saved) return <section className={card} role="status">
    <h2 className="text-lg font-bold">You’re on {list.name}’s waitlist</h2>
    <p>{list.inbox ? 'Look for instructor-approved openings in your notification inbox.' : 'Turn on in-app notifications in Settings to receive opening alerts.'}</p>
    <Button onClick={() => navigate(PARENT_WAITLIST_PATH)}>My waitlists</Button>
  </section>
  return <form className="grid gap-4" onSubmit={event => { event.preventDefault(); void submit(false) }}>
    <header className="rounded-2xl bg-sky-50 p-4 sm:p-5">
      <h2 className="text-xl font-bold">{list.name}</h2>
      <p className="mt-2 text-sm">Choose when and where your family can attend. Your instructor will see your name and preferences and can send matching openings to your inbox. An alert doesn’t reserve a place.</p>
    </header>
    {!list.inbox && <div className={card}>
      <AlertMessage>In-app notifications are off. Turn them on to receive alerts.</AlertMessage>
      <Button variant="secondary" type="button" onClick={() => navigate(NOTIFICATION_SETTINGS_PATH)}>Notification settings</Button>
    </div>}
    {!list.published ? <p>This instructor has paused their public page. You can still leave the waitlist.</p> :
      <fieldset disabled={busy} className="grid min-w-0 gap-4">
        <section className={card}>
          <h3 className="font-bold">Preferred locations</h3>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={choice} aria-pressed={!locations.length} onClick={() => setLocations([])}>Any location</button>
            {list.choices.map(l => <button key={l.id} type="button" className={choice}
              aria-pressed={locations.includes(l.id)} onClick={() => setLocations(toggle(locations,l.id))}>{l.name}</button>)}
          </div>
          {!!missing.length && <Button variant="ghost" type="button" onClick={() => setLocations(locations.filter(id => !missing.includes(id)))}>Remove unavailable locations</Button>}
        </section>
        <section className={card}>
          <h3 className="font-bold">Days and times</h3>
          <div className="flex flex-wrap gap-2">
            {ISO_WEEKDAYS.map(d => <button key={d.value} type="button" className={choice} aria-label={d.label}
              aria-pressed={days.includes(d.value)} onClick={() => setDays(toggle(days,d.value))}>{d.short}</button>)}
          </div>
          <p className="text-sm text-slate-600">Each window applies to all selected days in the course’s local time. The entire session must fit.</p>
          {windows.map((w,i) => <div key={i} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
            {(['start','end'] as const).map(field => <label key={field} className="grid min-w-0 gap-1 text-sm font-semibold">
              {field === 'start' ? 'From' : 'Until'}<span className="sr-only">Window {i+1}</span>
              <input required type="time" value={w[field]} className="min-h-11 w-full min-w-0 rounded-lg border border-slate-300 px-2"
                onChange={e => setWindows(windows.map((row,j) => i === j ? {...row,[field]:e.target.value} : row))} />
            </label>)}
            {windows.length>1 && <Button type="button" variant="ghost" aria-label={`Remove window ${i+1}`} onClick={() => setWindows(windows.filter((_,j) => j!==i))}>Remove</Button>}
          </div>)}
          {windows.length<7 && <Button type="button" variant="secondary" onClick={() => setWindows([...windows,{start:'',end:''}])}>Add a time window</Button>}
        </section>
        <Button type="submit" disabled={busy}>{list.joined ? 'Save preferences' : 'Join instructor waitlist'}</Button>
      </fieldset>}
    {error && <AlertMessage>{error}</AlertMessage>}
    {list.published && list.joined && <div>
      <Button type="button" variant="secondary" onClick={async () => {
        try { await navigator.clipboard.writeText(link); setShareNote('Waitlist link copied. Your preferences are private.') }
        catch { setShareNote(link) }
      }}>Copy link for another family</Button>
      {shareNote && <p className="break-all text-sm" role="status">{shareNote}</p>}
    </div>}
    {list.joined && (confirm ? <section className={card}>
      <p>Stop opening alerts from {list.name}? Your course waitlists won’t change.</p>
      <Button type="button" disabled={busy} onClick={() => void submit(true)}>Confirm leaving</Button>
      <Button type="button" variant="ghost" disabled={busy} onClick={() => setConfirm(false)}>Keep alerts</Button>
    </section> : <Button type="button" variant="ghost" disabled={busy} onClick={() => setConfirm(true)}>Leave instructor waitlist</Button>)}
  </form>
}
