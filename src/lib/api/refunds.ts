import { getSupabaseClient } from '../supabase'
import { formatAppError } from '../errors'
import { fetchSessionOutcomes, type SessionOutcome } from './schedule'
import type { Payment } from './paypal'

export type RefundPayment = Pick<Payment, 'id' | 'provider' | 'receipt_number' | 'gross_amount' | 'refunded_amount'>

/** The payments behind refunds, by id. */
export async function fetchRefundPayments(ids: string[]): Promise<Record<string, RefundPayment>> {
  const rows: RefundPayment[] = []
  for (let start = 0; start < ids.length; start += 100) {
    const { data, error } = await getSupabaseClient().from('payments').select('id,provider,receipt_number,gross_amount,refunded_amount').in('id', ids.slice(start, start + 100))
    if (error) throw new Error(formatAppError(error))
    rows.push(...data as RefundPayment[])
  }
  return Object.fromEntries(rows.map(p => [p.id, p]))
}

/**
 * Sends one approved refund, or checks one already sent. Repeating it never sends a second refund.
 * Returns the saved record, so the screen shows what the provider confirmed even when the response was lost.
 */
export async function sendSessionRefund(outcome: SessionOutcome): Promise<{ outcome: SessionOutcome; problem?: string }> {
  const { error } = await getSupabaseClient().functions.invoke('payment-refund', { body: { id: outcome.billing?.id } })
  const problem = error ? (await (error.context instanceof Response ? error.context.json() : Promise.resolve(null)).catch(() => null))?.error ?? 'No answer yet. This may still go through, so check it before returning the money another way.' : undefined
  const saved = (await fetchSessionOutcomes({ childId: outcome.child_id })).find(o => o.id === outcome.id)
  return { outcome: saved ?? outcome, problem }
}
