import { useRef, useState } from 'react'
import { saveQuietHours, type MessagePreferences } from '../../lib/api/notificationPreferences'
import { formatAppError } from '../../lib/errors'
import { clockLabel } from '../../lib/scheduleText'
import { AlertMessage, Field, SectionCard, Switch } from '../ui'
import { ActionButton } from '../ui/ActionButton'
import { controlClass } from '../ui/styles'

const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
const zones = (current: string) => [...new Set([current, deviceZone(), ...(typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [])])].sort()

export function QuietHours({ quiet, onSaved }: { quiet: MessagePreferences['quiet']; onSaved: (next: MessagePreferences) => void }) {
  // Equal times mean off, so the usual hours are offered when they are turned on.
  const off = quiet.start === quiet.end
  const [on, setOn] = useState(!off), [start, setStart] = useState(off ? '21:00' : quiet.start), [end, setEnd] = useState(off ? '08:00' : quiet.end)
  const [zone, setZone] = useState(quiet.timezone ?? deviceZone()), [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('')
  const working = useRef(false)
  const changed = on === off || (on && (start !== quiet.start || end !== quiet.end)) || zone !== quiet.timezone
  const edit = (apply: () => void) => { apply(); setMessage(''); setError('') }
  async function save() {
    if (working.current) return
    if (on && (!start || !end)) return setError('Choose a start and end time.')
    if (on && start === end) return setError('Choose two different times, or turn quiet hours off.')
    working.current = true; setBusy(true); setError(''); setMessage('')
    try { onSaved(await saveQuietHours(on ? start : '00:00', on ? end : '00:00', zone)); setMessage('Quiet hours saved.') } catch (cause) { setError(formatAppError(cause)) } finally { working.current = false; setBusy(false) }
  }
  return <SectionCard title="Quiet hours" icon="bedtime" className="[&>div:first-child>div]:pt-2.5 [&>div:first-child]:flex-nowrap" description={on && end ? `Push, email and texts wait until ${clockLabel(end)}. If a Session that starts before then is cancelled or moved, push and email still arrive.` : 'Push, email and texts can arrive at any time.'}
    action={<Switch label="Use quiet hours" checked={on} disabled={busy} onChange={next => edit(() => setOn(next))} />}>
    <form className="grid gap-4" onSubmit={event => { event.preventDefault(); void save() }}>
      {on && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field id="quiet-start" label="From"><input id="quiet-start" type="time" required className={controlClass} value={start} onChange={event => edit(() => setStart(event.target.value))} /></Field>
        <Field id="quiet-end" label="Until"><input id="quiet-end" type="time" required className={controlClass} value={end} onChange={event => edit(() => setEnd(event.target.value))} /></Field>
        <Field id="quiet-zone" label="Time zone" className="col-span-2 sm:col-span-1"><select id="quiet-zone" className={controlClass} value={zone} onChange={event => edit(() => setZone(event.target.value))}>
          {zones(zone).map(value => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</select></Field>
      </div>}
      {on && !quiet.timezone && <p className="text-sm text-slate-600">No time zone is saved yet, so each course’s own time zone is used.</p>}
      {error && <AlertMessage>{error}</AlertMessage>}
      <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
        <ActionButton type="submit" variant="secondary" disabled={busy || !changed}>{busy ? 'Saving…' : 'Save quiet hours'}</ActionButton>
        <p role="status" className="text-sm text-slate-600">{message}</p>
      </div>
    </form>
  </SectionCard>
}
