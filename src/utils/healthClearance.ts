import type { DeckFitness } from '../lib/api/budsClearance'

export type DeckClearanceStatus = 'BARRED' | 'FORM_PENDING' | 'CAUTION' | 'CLEARED'

export interface DeckClearanceState {
  status: DeckClearanceStatus
  label: string
  /** Material symbol shown beside the label. */
  icon: string
  detail: string
}

interface DeckClearanceChild {
  formPending?: boolean
}

/**
 * One deck status. Illness beats a missing form, which beats meal hold or low sleep.
 */
export function getDeckClearanceState(
  child: DeckClearanceChild,
  budsSubmission: DeckFitness | null | undefined,
): DeckClearanceState {
  const fitness = budsSubmission ?? null
  const formPending = Boolean(child.formPending) || fitness?.status === 'MISSING'

  if (fitness?.status === 'NOT_FIT') {
    return {
      status: 'BARRED',
      label: 'Stay home',
      icon: 'dangerous',
      detail: fitness.detail?.trim() || 'Illness reported. This swimmer stays out of the pool.',
    }
  }

  if (formPending) {
    return {
      status: 'FORM_PENDING',
      label: 'Form pending',
      icon: 'warning',
      detail: 'Daily BUDS is not in yet. The parent must sign it before this swimmer can get in the pool.',
    }
  }

  if (fitness?.status === 'HOLD_DIET' || fitness?.status === 'FLAGGED_CAUTION') {
    const mealHold = fitness.status === 'HOLD_DIET'
    return {
      status: 'CAUTION',
      label: mealHold ? 'Meal hold' : 'Low sleep',
      icon: mealHold ? 'restaurant' : 'bedtime',
      detail: fitness.detail?.trim() || (mealHold ? 'Meal hold is still active.' : 'Low sleep was reported.'),
    }
  }

  return {
    status: 'CLEARED',
    label: 'Cleared',
    icon: 'verified',
    detail: 'Checks passed for today.',
  }
}
