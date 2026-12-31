import { useRef, useState } from 'react'
import { confirmPhoneCode, requestPhoneCode } from '../../lib/api/notificationPreferences'
import { useAuth } from '../../hooks/useAuth'
import { fetchProfile } from '../../lib/api/profile'
import { formatAppError } from '../../lib/errors'
import { AlertMessage, Input } from '../ui'
import { ActionButton } from '../ui/ActionButton'

/** Adds or changes the number for texts. The number counts only after its code is entered. */
export function PhoneContact({ current, onConfirmed }: { current: string | null; onConfirmed: () => void }) {
  const [open, setOpen] = useState(false), [phone, setPhone] = useState(''), [code, setCode] = useState(''), [sentTo, setSentTo] = useState('')
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), working = useRef(false)
  const { user } = useAuth()
  /** Starts from the Account number when it has a country code. Typing first wins. */
  function start() {
    setOpen(true)
    if (current || !user) return
    void fetchProfile(user.id).then(profile => { const known = profile?.phone?.trim(); if (known?.startsWith('+')) setPhone(typed => typed || known) }, () => undefined)
  }
  async function run(action: () => Promise<void>) {
    if (working.current) return
    working.current = true; setBusy(true); setError('')
    try { await action() } catch (cause) {
      const text = formatAppError(cause)
      setError(/phone provider|sms provider|unsupported phone|phone.*disabled/i.test(text) ? 'Text messages are not set up yet, so a code can’t be sent.' : text)
    } finally { working.current = false; setBusy(false) }
  }
  const number = '+' + phone.replace(/\D/g, '')
  function request() {
    if (!phone.trim().startsWith('+') || !/^\+[1-9]\d{7,14}$/.test(number)) return setError('Start with + and the country code, such as +1 305 555 0100.')
    void run(async () => { await requestPhoneCode(number); setSentTo(number); setCode('') })
  }
  if (!open) return <ActionButton variant="secondary" size="sm" onClick={start}>{current ? 'Change number' : 'Add a phone number'}</ActionButton>
  return <form className="grid min-w-0 max-w-sm gap-3" aria-busy={busy} onSubmit={event => {
    event.preventDefault()
    if (sentTo) void run(async () => { await confirmPhoneCode(sentTo, code.trim()); setOpen(false); setSentTo(''); setPhone(''); onConfirmed() })
    else request()
  }}>
    {sentTo ? <Input label={`Code sent to ${sentTo}`} inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={code} autoFocus onChange={event => setCode(event.target.value)} />
      : <Input label="Mobile number" type="tel" autoComplete="tel" placeholder="+1 305 555 0100" value={phone} autoFocus onChange={event => { setPhone(event.target.value); setError('') }} />}
    {!sentTo && <p className="text-sm text-slate-600">Texts go only to this number once you confirm it. Your Account number does not change.</p>}
    {error && <AlertMessage>{error}</AlertMessage>}
    <div className="flex flex-wrap gap-2">
      <ActionButton type="submit" disabled={busy || (sentTo ? !code.trim() : !phone.trim())}>{sentTo ? busy ? 'Confirming…' : 'Confirm number' : busy ? 'Sending…' : 'Text me a code'}</ActionButton>
      {sentTo && <ActionButton variant="ghost" disabled={busy} onClick={() => { setSentTo(''); setError('') }}>Use another number</ActionButton>}
      {!sentTo && <ActionButton variant="ghost" disabled={busy} onClick={() => { setOpen(false); setError('') }}>Not now</ActionButton>}
    </div>
  </form>
}
