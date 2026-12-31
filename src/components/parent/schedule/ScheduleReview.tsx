import { useEffect, useRef, useState } from 'react'
import { useLoaded } from '../../../hooks/useLoaded'
import { previewScheduleChange, submitScheduleChange, type DescribedItem, type ScheduleProblem, type SchedulePreview } from '../../../lib/api/schedule'
import { bookingPriceLabel } from '../../../lib/billing'
import { draftItems, scheduleError, skipKey, type Draft } from '../../../lib/familySchedule'
import { amountLabel, clockLabel, problemText, sessionDateLabel, zoneLabel } from '../../../lib/scheduleText'
import { AlertMessage, MaterialIcon, SectionCard } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'
import { CheckboxField } from '../../ui/CheckboxField'
import { SkeletonCards } from '../../ui/LoadingSkeleton'
import { TextArea } from '../../ui/TextArea'
import { ItemTimes } from './ItemTimes'
import { PolicyList } from './PolicyList'

const keyStore = 'schedule-request'
/** The same request keeps its key through retries and a refresh, so it can only be created once. */
function submissionKey(userId: string, body: string): string {
  const owner = `${userId} ${body}`
  try {
    const saved = JSON.parse(sessionStorage.getItem(keyStore) ?? 'null') as { owner: string; key: string } | null
    if (saved?.owner === owner) return saved.key
  } catch { /* unreadable: make a new one */ }
  const key = crypto.randomUUID()
  sessionStorage.setItem(keyStore, JSON.stringify({ owner, key }))
  return key
}

export function ScheduleReview({ draft, userId, enrolled, onChange, onEdit, onSent }: {
  draft: Draft; userId: string
  /** True when the student already has a weekly place in the course. */
  enrolled: (childId: string, courseId: string) => boolean
  onChange: (draft: Draft) => void
  onEdit: (childId: string, courseId: string) => void
  onSent: (id: string) => void
}) {
  const { kind } = draft, items = draftItems(draft), body = JSON.stringify(items)
  const { data, error, loading, reload } = useLoaded(kind + body, () => previewScheduleChange(kind, items))
  // Without the skips, so each date left out can say why.
  const skipped = kind === 'block' && items.some(i => i.skip)
  const whole = useLoaded(skipped ? body : null, () => previewScheduleChange(kind, draftItems(draft, false)))
  const [conflict, setConflict] = useState<{ body: string; result: SchedulePreview }>()
  const [note, setNote] = useState('')
  const [accepted, setAccepted] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const lock = useRef(false), notice = useRef<HTMLDivElement>(null)
  const refused = conflict?.body === body ? conflict.result : undefined, shown = refused ?? data
  useEffect(() => { if (refused) notice.current?.focus() }, [refused])

  if (error && !shown) return <div className="grid justify-items-start gap-3"><AlertMessage>{scheduleError(error)}</AlertMessage>
    <div className="flex flex-wrap gap-2"><ActionButton onClick={reload} disabled={loading}>Try again</ActionButton><ActionButton variant="secondary" onClick={() => onChange({ ...draft, review: false })}>Change times</ActionButton></div></div>
  if (!shown) return <SkeletonCards layout="session" count={2} label="Checking these times" />

  const problems = new Map<number, ScheduleProblem>(shown.problems.map(p => [p.item, p]))
  const policies = new Map(shown.items.map(item => [item.class, item]))
  const terms = [...policies.values()].map(item => item.policy.id).join()
  // Single Sessions and blocks have no checkout, so the family pays the instructor.
  const dated = draft.original ? [] : [...policies.values()].filter(item => item.date)
  const priced = shown.items.filter(item => item.day && !item.date && !draft.original && !enrolled(item.child, item.class) && item.price != null)
  const groups = new Map<string, { item: DescribedItem; index: number }[]>()
  shown.items.forEach((item, index) => {
    const key = kind === 'block' ? [item.child, item.class, item.start, new Date(item.date + 'T12:00Z').getUTCDay()].join() : String(index)
    groups.set(key, [...(groups.get(key) ?? []), { item, index }])
  })
  const left = whole.data?.items.flatMap((item, index) => draft.skip.includes(skipKey(item)) ? [{ item, why: whole.data!.problems.find(p => p.item === index) }] : []) ?? []
  const out = (item: DescribedItem) => onChange(kind === 'block' ? { ...draft, skip: [...draft.skip, skipKey(item)] }
    : { ...draft, picks: draft.picks.filter(p => !(p.child === item.child && p.course === item.class && p.on === String(item.date ?? item.day) && p.start === item.start)), review: draft.picks.length > 1 })

  async function submit() {
    if (lock.current || !shown || problems.size || accepted !== terms) return
    lock.current = true
    setBusy(true)
    setProblem('')
    const sent = items.map(item => ({ ...item, policy: policies.get(item.class)?.policy.id,
      ...(item.day && !draft.original && kind === 'weekly' && !enrolled(item.child, item.class) ? { price: policies.get(item.class)?.price } : {}) }))
    try {
      const result = await submitScheduleChange({ key: submissionKey(userId, JSON.stringify([kind, sent])), kind, items: sent, note: note.trim() || undefined, accepted: true })
      sessionStorage.removeItem(keyStore)
      if (result.status !== 'conflict') return onSent(result.id)
      setConflict({ body, result })
    } catch (err) { setProblem(scheduleError(err)) }
    lock.current = false
    setBusy(false)
  }

  return <div className="grid gap-6">
    {problems.size > 0 && <div ref={notice} tabIndex={-1} role="alert" className="flex items-start gap-2.5 rounded-xl bg-slate-100 px-4 py-3 text-sm outline-none">
      <MaterialIcon name="error" size={20} className="shrink-0 text-red-600" />
      <p><strong>{problems.size === 1 ? 'One time is not available.' : `${problems.size} times are not available.`}</strong> {refused ? 'Nothing was sent. ' : ''}Your current bookings have not changed.</p>
    </div>}
    <SectionCard title={kind === 'reschedule' ? 'Requested change' : 'Requested times'}>
      <ul className="flat-list">{[...groups].map(([key, rows]) => {
        const { item } = rows[0], failed = rows.filter(row => problems.has(row.index)), many = kind === 'block'
        return <li key={key} className="grid min-w-0 gap-2 break-words">
          <p className="font-semibold">{item.student_name} · {item.course}</p>
          {many ? <>
            <p className="text-sm">{clockLabel(item.start)} {zoneLabel(item.timezone)}{item.after?.location ? ` · ${item.after.location}` : ''}</p>
            <ul className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2" aria-label="Dates">{rows.filter(row => !problems.has(row.index)).map(row => {
              const card = row.item.after && 'date' in row.item.after ? row.item.after : null
              return <li key={row.index} className="font-semibold">{sessionDateLabel(card?.date ?? row.item.date!)}{card && card.start !== row.item.start ? `, ${clockLabel(card.start)}` : ''}{card?.moved && card.location !== item.after?.location ? `, ${card.location}` : ''}</li>
            })}</ul>
          </> : <ItemTimes item={item} />}
          {failed.map(row => {
            const why = problems.get(row.index)!
            return <div key={row.index} className="grid gap-2 rounded-xl bg-slate-100 px-4 py-3 text-sm">
              <p className="flex items-start gap-2"><MaterialIcon name="event_busy" size={20} className="shrink-0 text-red-600" /><span>{many && `${sessionDateLabel(row.item.date!)}: `}{why.reason === 'unavailable' && why.message ? why.message : problemText(why.reason)}</span></p>
              <div className="flex flex-wrap gap-2">
                {(many || draft.picks.length > 1) && <ActionButton variant="secondary" size="sm" onClick={() => out(row.item)}>{many ? 'Leave out this date' : `Remove ${row.item.student}’s time`}</ActionButton>}
                {!many && <ActionButton variant="secondary" size="sm" onClick={() => onEdit(row.item.child, row.item.class)}>Choose another time</ActionButton>}
              </div>
            </div>
          })}
          {!failed.length && <p className="text-sm text-on-surface-variant">{item.before ? 'Now: booked. After you send: the current time stays booked until the instructor approves the new one.' : 'Now: not booked. After you send: waiting for approval.'}</p>}
        </li>
      })}</ul>
      {left.length > 0 && <div className="mt-4 grid gap-1 text-sm"><h3 className="font-semibold">Not included</h3>
        <ul>{left.map(({ item, why }) => <li key={skipKey(item)}>{sessionDateLabel(item.date!)}{groups.size > 1 ? `, ${item.student}` : ''}: {why ? problemText(why.reason) : 'Left out by you.'}</li>)}</ul></div>}
      <ActionButton variant="ghost" className="-ml-3 mt-2" disabled={busy} onClick={() => onChange({ ...draft, review: false })}>Change times</ActionButton>
    </SectionCard>
    {[...policies.values()].map(item => <SectionCard key={item.class} title="Cancellation policy" description={policies.size > 1 ? item.course : undefined}><PolicyList policy={item.policy} /></SectionCard>)}
    <SectionCard title="Send to the instructor">
      <div className="grid gap-4">
        {priced.length > 0 && <p className="text-sm">{priced.map(item => `${item.student}: ${bookingPriceLabel(item.price, item.currency)}`).join('. ')}. {priced.some(item => Number(item.price) > 0) ? 'Checkout opens after approval.' : ''}</p>}
        {dated.map(item => <p key={item.class} className="text-sm">{item.course}: {item.price == null ? 'Ask your instructor for the price.'
          : Number(item.price) > 0 ? `${amountLabel(item.price, item.currency)} per Session. Your instructor will tell you how to pay.` : 'Free.'}</p>)}
        <p className="text-sm">Nothing is charged now. {shown.items.length > 1 ? 'These times are approved together or not at all.' : 'The place is yours once the instructor approves it.'}</p>
        <TextArea label="Note to the instructor (optional)" rows={2} maxLength={500} value={note} disabled={busy} onChange={event => setNote(event.target.value)} />
        <CheckboxField checked={accepted === terms} onChange={yes => setAccepted(yes ? terms : '')}>I agree to these times and the cancellation policy.</CheckboxField>
        {problem && <div className="grid justify-items-start gap-2"><AlertMessage>{problem}</AlertMessage>{/policy changed|Review/i.test(problem) && <ActionButton variant="secondary" size="sm" onClick={() => { setProblem(''); setAccepted(''); reload() }}>Load the latest details</ActionButton>}</div>}
        <ActionButton fullWidth className="sm:w-auto sm:justify-self-start" disabled={busy || loading || problems.size > 0 || accepted !== terms} onClick={() => void submit()}>
          {busy ? 'Sending request…' : kind === 'reschedule' ? 'Request this change' : 'Send request'}</ActionButton>
        {refused && <ActionButton variant="ghost" className="justify-self-start" disabled={loading} onClick={() => { setConflict(undefined); reload() }}>Check again</ActionButton>}
      </div>
    </SectionCard>
  </div>
}
