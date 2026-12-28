import { useEffect, useState } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { AlertMessage, Popup } from '../../components/ui'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { approveOpening, reviewOpenings, type Opening, type OpeningReview } from '../../lib/api/openingAlerts'
import { familyWaitlistPath, INSTRUCTOR_PUBLIC_PAGE_PATH } from '../../lib/appNavigation'
import { publicAppOrigin } from '../../lib/env'
import { formatAppError } from '../../lib/errors'
import { formatTimeRange12h, weekdayListLabel, weekdayLong } from '../../lib/courseSchedule'
import { formatDateOnlyForDisplay } from '../../lib/dateOnly'

const card = 'grid min-w-0 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5'
const openingKey = (item: Opening) => [item.preference,item.rule,item.start].join('/')

export default function InstructorOpenings() {
  const {user} = useAuth()
  const {navigate,goBack} = useAppPath()
  const [review,setReview] = useState<OpeningReview>()
  const [busy,setBusy] = useState(true)
  const [message,setMessage] = useState('')
  const [error,setError] = useState('')
  const [selected,setSelected] = useState('')
  const [version,refresh] = useState(0)
  const link = new URL(familyWaitlistPath(user?.id ?? ''),publicAppOrigin()).href
  function reload() {
    setBusy(true)
    setError('')
    setSelected('')
    refresh(value => value+1)
  }
  useEffect(() => {
    let current = true
    void reviewOpenings().then(data => {
      if (current) setReview(data)
    }).catch(e => {
      if (current) { setError(formatAppError(e)); setReview(undefined) }
    }).finally(() => { if (current) setBusy(false) })
    return () => { current = false }
  },[version])

  async function send(item: Opening) {
    if (busy || selected !== openingKey(item)) return
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const sent = await approveOpening(item)
      setMessage(sent ? 'Opening alert sent to the family’s inbox.' : 'This match changed or was already sent. No new alert was sent.')
      reload()
    } catch(e) { setError(formatAppError(e)); setBusy(false) }
  }

  return <InstructorShell activeTab="courses" onNavigate={navigate} instructorName={user?.fullName ?? ''}
    screenTitle="Instructor waitlist" onBack={() => goBack(INSTRUCTOR_PUBLIC_PAGE_PATH)}>
    <div className="mx-auto grid max-w-3xl gap-4 px-margin-screen py-5 text-ocean-navy">
      <section className="grid min-w-0 gap-3 rounded-2xl bg-sky-50 p-4 sm:p-5">
        <h2 className="text-lg font-bold">Share your waitlist</h2>
        <p className="text-sm">Families can choose locations and times for future openings. You decide which matches receive an alert. Course waitlist positions stay unchanged.</p>
        {review?.published ? <>
          <input aria-label="Family waitlist link" className="min-h-11 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm"
            value={link} readOnly onFocus={event => event.target.select()} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={async () => {
              try { await navigator.clipboard.writeText(link); setMessage('Waitlist link copied.') }
              catch { setMessage('Select and copy the waitlist link above.') }
            }}>Copy waitlist link</Button>
            {typeof navigator.share === 'function' && <Button variant="secondary" onClick={async () => {
              try { await navigator.share({title:'Instructor waitlist',url:link}) }
              catch(e) { if ((e as Error).name !== 'AbortError') setMessage('Copy the link to share it.') }
            }}>Share</Button>}
          </div>
        </> : review && <Button className="text-center" onClick={() => navigate(INSTRUCTOR_PUBLIC_PAGE_PATH)}>Publish your page to share</Button>}
      </section>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">Families{review && ` (${review.families.length})`}</h2>
        <Button disabled={busy} variant="secondary" onClick={() => { setMessage(''); reload() }}>Refresh matches</Button>
      </div>
      {busy && <p role="status">Checking openings…</p>}
      {message && <p className="rounded-lg bg-sky-50 p-3 text-sm" role="status">{message}</p>}
      {error && <AlertMessage>{error}</AlertMessage>}
      {review && !review.families.length && <p className={card}>No families have joined yet. Share your link to collect preferences.</p>}
      {review?.families.map(family => {
        const matches = review.matches.filter(item => item.preference === family.id)
        return <article key={family.id} className={card}>
          <div>
            <h3 className="font-bold">{family.name}</h3>
            <p className="mt-1 text-sm">{family.locations.join(' · ') || 'Any location'}</p>
            <p className="text-sm text-slate-600">{weekdayListLabel(family.days)} · {family.windows.map(w => formatTimeRange12h(w.start,w.end)).join(' or ')}</p>
          </div>
          {!matches.length ? <p className="text-sm text-slate-600">No new matching openings to send.</p> :
            <Popup title={`Matching times for ${family.name}`} trigger={open => <Button variant="secondary" className="justify-self-start" onClick={open}>Review matching times ({matches.length})</Button>}>
              {close => <>{matches.map(item => <div key={openingKey(item)} className="grid gap-2 border-b border-slate-200 py-3 first:pt-0 last:border-0 text-sm">
                <strong>{item.name} · {item.venue || 'Location to confirm'}</strong>
                <span>{weekdayLong(item.day)} · {formatTimeRange12h(item.start,item.end)} · {item.zone}</span>
                <span>{formatDateOnlyForDisplay(item.from)} – {item.until ? formatDateOnlyForDisplay(item.until) : 'ongoing'} · {item.places} open</span>
                {selected === openingKey(item) ? <>
                  <p>Send this time to {family.name}’s inbox? This won’t reserve a place.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={busy} onClick={() => void send(item).then(close)}>Approve and send</Button>
                    <Button variant="ghost" disabled={busy} onClick={() => setSelected('')}>Cancel</Button>
                  </div>
                </> : <Button variant="secondary" disabled={busy} onClick={() => setSelected(openingKey(item))}>Review alert</Button>}
              </div>)}</>}
            </Popup>}
        </article>
      })}
    </div>
  </InstructorShell>
}
