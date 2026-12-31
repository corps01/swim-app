import { useRef, useState } from 'react'
import { withdrawScheduleRequest, type ScheduleRequest } from '../../../lib/api/schedule'
import { closedBooking } from '../../../lib/billing'
import { kindLabel, requestStatus, scheduleError } from '../../../lib/familySchedule'
import { problemText, sessionDateLabel } from '../../../lib/scheduleText'
import { AlertMessage, StatusBadge } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'
import { ItemTimes } from './ItemTimes'

/** One request as sent. Dated items for one student at one time read as a single block. */
export function RequestCard({ request, onChanged }: { request: ScheduleRequest; onChanged: () => void }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const answer = request.status === 'declined' || request.status === 'withdrawn' ? closedBooking(request.instructor_note) : null
  const status = { ...requestStatus[request.status], ...(request.status === 'declined' ? { label: answer!.label } : {}) }
  const groups = new Map<string, ScheduleRequest['items']>()
  for (const item of request.items) {
    const key = item.child + item.class + (request.kind === 'block' ? item.start : item.id)
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  async function withdraw() {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try { await withdrawScheduleRequest(request.id); setConfirming(false) } catch (err) { setError(scheduleError(err)) } finally {
      lock.current = false
      setBusy(false)
      onChanged()
    }
  }
  return <article className="grid min-w-0 gap-3 break-words">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold text-on-surface">{kindLabel[request.kind]} with {request.instructor}</h3>
      <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
    </header>
    <ul className="grid gap-3">{[...groups.values()].map(items => <li key={items[0].id} className="grid gap-1">
      <p className="text-sm text-on-surface">{items[0].student_name} · {items[0].course}</p>
      <ItemTimes item={items[0]} />
      {items.length > 1 && <p className="text-sm text-on-surface-variant">{items.length} dates: {items.map(item => item.date && sessionDateLabel(item.date)).join('; ')}</p>}
    </li>)}</ul>
    {request.status === 'pending' && request.kind === 'reschedule' && <p className="text-sm text-on-surface-variant">The current time stays booked until this is approved.</p>}
    {request.status === 'pending' && request.conflict?.length ? <div className="rounded-xl bg-slate-100 px-4 py-3 text-sm">
      <p className="font-semibold">The instructor could not approve this yet. Nothing changed.</p>
      <ul>{request.conflict.map(problem => <li key={problem.item + problem.reason}>{request.items[problem.item] && `${request.items[problem.item].student}: `}{problem.message ?? problemText(problem.reason)}</li>)}</ul>
    </div> : null}
    {request.note && <p className="text-sm text-on-surface-variant">Your note: {request.note}</p>}
    {request.instructor_note && <p className="text-sm text-on-surface">{answer?.text ?? `Instructor’s note: ${request.instructor_note}`}</p>}
    {error && <AlertMessage>{error}</AlertMessage>}
    {request.status === 'pending' && (confirming ? <div className="flex flex-wrap gap-2">
      <ActionButton variant="ghost" size="sm" disabled={busy} onClick={() => setConfirming(false)}>Keep request</ActionButton>
      <ActionButton size="sm" className="!bg-red-600 hover:!bg-red-700" disabled={busy} onClick={() => void withdraw()}>{busy ? 'Withdrawing…' : 'Withdraw request'}</ActionButton>
    </div> : <ActionButton variant="secondary" size="sm" className="justify-self-start" onClick={() => setConfirming(true)}>Withdraw request</ActionButton>)}
  </article>
}
