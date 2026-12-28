import type { DeckFitness } from '../lib/api/budsClearance'

export type DeckClearanceStatus = 'BARRED' | 'FORM_PENDING' | 'CAUTION' | 'CLEARED' | 'UNKNOWN'

export interface DeckClearanceState {
  status: DeckClearanceStatus
  label: string
  /** Material symbol shown beside the label. */
  icon: string
  detail: string
}

interface DeckClearanceChild {
  formPending?: boolean
  checksAvailable?: boolean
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
        detail: fitness.detail?.trim() || 'Illness reported. This student should skip the session.',
    }
  }

  if (formPending) {
    return {
      status: 'FORM_PENDING',
      label: 'Form pending',
      icon: 'warning',
      detail: fitness?.status === 'MISSING'
        ? 'The daily check-in is due. A parent must sign it before this student can attend the Session.'
        : 'A required form still needs a parent signature.',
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

  if (child.checksAvailable === false || !fitness) {
    return {
      status: 'UNKNOWN',
      label: child.checksAvailable === false ? 'Check unavailable' : 'No check-in due',
      icon: 'info',
      detail: child.checksAvailable === false ? 'Form or check-in status could not be confirmed yet.' : 'No daily check-in is assigned.',
    }
  }

  return {
    status: 'CLEARED',
    label: 'Cleared',
    icon: 'verified',
    detail: 'Checks passed for today.',
  }
}
