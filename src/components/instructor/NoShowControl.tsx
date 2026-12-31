import { useEffect, useId, useState } from 'react'
import { useSessionEnded } from '../../hooks/useSessionEnded'
import { correctNoShow, markNoShow, type CoursePolicy, type InstructorSession, type SessionOutcome } from '../../lib/api/schedule'
import { fetchStudentSessionPolicy } from '../../lib/api/sessionCompletion'
import { formatAppError } from '../../lib/errors'
import { amountLabel, billingStateLabel } from '../../lib/scheduleText'
import type { AttendanceMark } from '../../lib/sessionAttendance'
import { AlertMessage, Field, Input, StatusBadge } from '../ui'
import { ActionButton } from '../ui/ActionButton'
import { SkeletonLine } from '../ui/LoadingSkeleton'

function consequence(policy: CoursePolicy): string {
  const money = amountLabel(policy.no_show_amount, policy.currency)
  switch (policy.no_show) {
    case 'fee': return `The course policy adds a ${money} fee to the family’s balance.`
    case 'credit': return `The course policy records a ${money} credit for the family.`
    case 'refund': return `The course policy sets up a ${money} refund for you to review. Nothing is sent yet.`
    case 'review': return 'The course policy leaves the charge to you. It will wait in your billing reviews.'
    default: return 'The course policy has no charge or credit for a missed Session.'
  }
}

/** Mark no-show and Correct for one student, after the Session ends. `correctTo` opens the correction with that mark chosen. */
export function NoShowControl({ session, childId, student, mark, outcome, correctTo, onCorrecting, onSaved }: {
  session: InstructorSession; childId: string; student: string; mark: AttendanceMark; outcome?: SessionOutcome
  correctTo: AttendanceMark | null; onCorrecting: (mark: AttendanceMark | null) => void; onSaved: (outcome: SessionOutcome, mark: AttendanceMark | null) => void
}) {
  const ended = useSessionEnded(session.ends_at), id = useId()
  const [confirming, setConfirming] = useState(false), [policy, setPolicy] = useState<CoursePolicy | null>(null)
  const [note, setNote] = useState(''), [saving, setSaving] = useState(false), [error, setError] = useState<string | null>(null), [attempt, setAttempt] = useState(0)
  const active = outcome && !outcome.corrected_at ? outcome : null
  const key = { classId: session.class_id, baseDate: session.base_date, baseStart: session.base_start }

  useEffect(() => {
    if (!confirming || policy) return
    let current = true
    fetchStudentSessionPolicy(session, childId).then(next => { if (current) setPolicy(next) }, problem => { if (current) setError(formatAppError(problem)) })
    return () => { current = false }
  }, [confirming, policy, session, childId, attempt])

  async function save(work: () => Promise<SessionOutcome>, next: AttendanceMark | null) {
    if (saving) return
    setSaving(true); setError(null)
    try { onSaved(await work(), next); setConfirming(false); onCorrecting(null); setNote('') } catch (problem) { setError(formatAppError(problem)) } finally { setSaving(false) }
  }

  if (!ended || session.cancelled) return null
  if (active) return <div className="flex flex-col gap-3">
    <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1">
      <StatusBadge tone="danger">No-show</StatusBadge>
      <span className="min-w-0 break-words text-sm text-slate-600">{billingStateLabel(active)}{active.reason ? ` · ${active.reason}` : ''}</span>
      {!correctTo && <ActionButton variant="ghost" className="ml-auto" aria-label={`Correct no-show for ${student}`} onClick={() => onCorrecting('present')}>Correct</ActionButton>}
    </div>
    {correctTo && <form className="flex flex-col gap-3" onSubmit={event => { event.preventDefault(); void save(() => correctNoShow(active.id, note.trim(), correctTo === 'unmarked' ? undefined : correctTo), correctTo === 'unmarked' ? null : correctTo) }}>
      <fieldset disabled={saving}><legend className="text-label-md text-on-surface">{student} was</legend>
        <div className="mt-1 flex flex-wrap gap-x-5">{([['present', 'Present'], ['absent', 'Absent, not a no-show'], ['unmarked', 'As marked before']] as const).map(([value, label]) =>
          <label key={value} className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name={`${id}-mark`} className="size-5 accent-primary" checked={correctTo === value} onChange={() => onCorrecting(value)} />{label}</label>)}</div>
      </fieldset>
      <Field id={`${id}-note`} label="What was wrong? The family can see this."><Input id={`${id}-note`} required maxLength={500} value={note} onChange={event => setNote(event.target.value)} /></Field>
      {active.billing && <p className="text-sm text-slate-600">An unpaid fee or credit is removed. A payment already recorded or refunded waits for your review.</p>}
      {error && <AlertMessage>Not saved. {error}</AlertMessage>}
      <div className="flex flex-wrap justify-end gap-2">
        <ActionButton variant="ghost" disabled={saving} onClick={() => { onCorrecting(null); setError(null) }}>Keep no-show</ActionButton>
        <ActionButton type="submit" disabled={saving || !note.trim()}>{saving ? 'Saving…' : 'Correct no-show'}</ActionButton>
      </div>
    </form>}
  </div>

  return <div className="flex flex-col gap-3">
    {outcome?.corrected_at && <p className="text-sm text-slate-600">No-show corrected{outcome.correction_note ? `: ${outcome.correction_note}` : '.'}</p>}
    {mark !== 'present' && !confirming && <ActionButton variant="ghost" className="self-start" aria-label={`Mark ${student} as a no-show`} onClick={() => { setPolicy(null); setConfirming(true) }}>Mark no-show</ActionButton>}
    {confirming && <form className="flex flex-col gap-3 rounded-xl bg-slate-100 p-4" onSubmit={event => { event.preventDefault(); void save(() => markNoShow(key, childId, note.trim() || undefined), 'absent') }}>
      <p className="text-sm text-slate-900">{policy ? <>{consequence(policy)} {student} is marked absent and the family is told.</> : error ? null : <SkeletonLine label="Loading the policy" />}</p>
      <Field id={`${id}-reason`} label="Reason (optional). The family can see this."><Input id={`${id}-reason`} maxLength={500} value={note} onChange={event => setNote(event.target.value)} /></Field>
      {error && <AlertMessage>{policy ? 'Not saved. ' : ''}{error}</AlertMessage>}
      <div className="flex flex-wrap justify-end gap-2">
        <ActionButton variant="ghost" disabled={saving} onClick={() => { setConfirming(false); setError(null) }}>Cancel</ActionButton>
        {policy ? <ActionButton type="submit" disabled={saving}>{saving ? 'Saving…' : 'Mark no-show'}</ActionButton>
          : error && <ActionButton variant="secondary" onClick={() => { setError(null); setAttempt(n => n + 1) }}>Try again</ActionButton>}
      </div>
    </form>}
  </div>
}
