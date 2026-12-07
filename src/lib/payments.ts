import { useSyncExternalStore } from 'react'

export type PaymentProviderId = 'stripe' | 'paypal' | 'square'
export type DepositMode = 'None' | 'Per course' | 'Per session'

export interface PaymentState {
  connectedProviders: Record<PaymentProviderId, boolean>
  billing: {
    depositMode: DepositMode
    accrualDay: string
    siblingDiscountPercent: number
  }
}

const STORAGE_KEY = 'splashpass.demo.payment-state'

const defaultState: PaymentState = {
  connectedProviders: { stripe: true, paypal: false, square: false },
  billing: { depositMode: 'Per course', accrualDay: 'Friday', siblingDiscountPercent: 10 },
}

function readState(): PaymentState {
  if (typeof window === 'undefined') return defaultState
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (!stored) return defaultState
    const parsed = JSON.parse(stored) as Partial<PaymentState>
    return {
      ...defaultState,
      ...parsed,
      connectedProviders: { ...defaultState.connectedProviders, ...parsed.connectedProviders },
      billing: { ...defaultState.billing, ...parsed.billing },
    }
  } catch {
    return defaultState
  }
}

let state = readState()
const listeners = new Set<() => void>()

function commit(next: PaymentState) {
  state = next
  if (typeof window !== 'undefined') window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  listeners.forEach((listener) => listener())
}

export function subscribeToPaymentState(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getPaymentState() {
  return state
}

export function usePaymentState() {
  return useSyncExternalStore(subscribeToPaymentState, getPaymentState, getPaymentState)
}

export function togglePaymentProvider(provider: PaymentProviderId) {
  commit({
    ...state,
    connectedProviders: { ...state.connectedProviders, [provider]: !state.connectedProviders[provider] },
  })
}

export function updatePaymentBilling(update: Partial<PaymentState['billing']>) {
  commit({ ...state, billing: { ...state.billing, ...update } })
}
