import { useCallback, useEffect, useState } from 'react'
import { useAppPath } from '../../hooks/useAppPath'
import { INSTRUCTOR_BILLING_REVIEWS_PATH } from '../../lib/appNavigation'
import { useAuth } from '../../hooks/useAuth'
import { fetchSessionOutcomes, type SessionOutcome } from '../../lib/api/schedule'
import { amountLabel, billingStateLabel, instantLabel } from '../../lib/scheduleText'
import { billingStates, outcomeReason } from '../../lib/sessionBilling'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { AlertMessage, SectionCard, StatusBadge } from '../ui'
import { ActionButton as Button } from '../ui/ActionButton'

/** Credits, fees and refunds from cancelled or missed Sessions. Shows nothing when there are none. */
export function SessionOutcomes({ childId, courseId }: { childId?: string; courseId?: string }) {
  const { isInstructor } = useAuth(), { navigate } = useAppPath()
  const [rows, setRows] = useState<SessionOutcome[]>(), [error, setError] = useState(''), [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let current = true
    fetchSessionOutcomes({ childId }).then(all => { if (current) { setRows(all.filter(o => o.billing && (!courseId || o.class_id === courseId))); setError('') } })
      .catch(e => { if (current) setError(formatAppError(e)) })
    return () => { current = false }
  }, [childId, courseId, attempt])
  const retry = useCallback(() => { setError(''); setRows(undefined); setAttempt(n => n + 1) }, [])
  if (!rows?.length && !error) return null
  const credits = new Map<string, number>()
  rows?.forEach(({ billing: b }) => { if (b?.kind === 'credit' && b.state === 'recorded') credits.set(b.currency, (credits.get(b.currency) ?? 0) + Math.round(Number(b.amount) * 100)) })
  return <SectionCard title="Credits, fees and refunds" icon="receipt_long" description="From cancelled or missed Sessions">
    {error ? <div className="grid justify-items-start gap-2"><AlertMessage>{isInstructor ? error : parentErrorMessage(error)}</AlertMessage><Button variant="secondary" onClick={retry}>Try again</Button></div>
      : <>
        {credits.size > 0 && <div className="mb-4 grid justify-items-start gap-2 text-sm"><p>Total credit recorded: <strong className="tabular-nums">{[...credits].map(([currency, cents]) => amountLabel(cents / 100, currency)).join(' · ')}</strong>. {isInstructor ? 'Take it off the next amount you bill.' : 'Ask your instructor to take it off the next amount due.'}</p>
          {isInstructor && <Button variant="secondary" onClick={() => navigate(INSTRUCTOR_BILLING_REVIEWS_PATH)}>Mark a credit as used</Button>}</div>}
        <ul className="loaded-content flat-list">{rows?.map(o => <li key={o.id} className="flex items-start justify-between gap-3 text-sm">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{billingStateLabel(o)}</p>
            <p className="text-slate-600">{!courseId && `${o.student} · ${o.course} · `}{instantLabel(o.starts_at, o.timezone)}</p>
            <p className="text-slate-600">{outcomeReason(o)}{o.corrected_at && ' · corrected later'}</p>
            {o.billing!.state === 'settled' && o.billing!.note && <p className="mt-1 break-words text-slate-600">{o.billing!.note}</p>}
          </div>
          <StatusBadge tone={billingStates[o.billing!.state][0]}>{billingStates[o.billing!.state][1]}</StatusBadge>
        </li>)}</ul>
      </>}
  </SectionCard>
}
