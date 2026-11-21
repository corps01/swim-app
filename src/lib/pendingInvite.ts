import { normalizeCourseCodeInput } from './courseCode'
import { PARENT_ENROLL_PATH } from './appNavigation'

const PENDING_INVITE_SESSION_KEY = 'splashpass:pendingInviteCode'
const PENDING_SLOT_SESSION_KEY = 'splashpass:pendingInviteSlot'

/** `HHMM` slot from a time slot invite link, kept with the code through sign-in. */
export function getStoredPendingSlot(): string {
  const raw = sessionStorage.getItem(PENDING_SLOT_SESSION_KEY) ?? ''
  return /^\d{4}$/.test(raw) ? raw : ''
}

export function setStoredPendingSlot(slot: string | null | undefined): void {
  const value = slot?.replace(':', '').trim() ?? ''
  if (/^\d{4}$/.test(value)) sessionStorage.setItem(PENDING_SLOT_SESSION_KEY, value)
  else sessionStorage.removeItem(PENDING_SLOT_SESSION_KEY)
}

export function getStoredPendingInviteCode(): string {
  const raw = sessionStorage.getItem(PENDING_INVITE_SESSION_KEY)
  return raw ? normalizeCourseCodeInput(raw) : ''
}

export function setStoredPendingInviteCode(code: string): void {
  const normalized = normalizeCourseCodeInput(code)
  if (!normalized) {
    sessionStorage.removeItem(PENDING_INVITE_SESSION_KEY)
    return
  }
  sessionStorage.setItem(PENDING_INVITE_SESSION_KEY, normalized)
}

export function clearStoredPendingInviteCode(): void {
  sessionStorage.removeItem(PENDING_INVITE_SESSION_KEY)
  sessionStorage.removeItem(PENDING_SLOT_SESSION_KEY)
}

/** Drop stored invite when lookup proves the code invalid (avoids redirect loops). */
export function clearPendingInviteIfMatches(code: string): void {
  const normalized = normalizeCourseCodeInput(code)
  if (!normalized) return
  if (getStoredPendingInviteCode() === normalized) {
    clearStoredPendingInviteCode()
  }
}

/** Persist `?invite=` from the current URL for post-auth enrollment (any path). */
export function persistInviteFromCurrentUrl(): void {
  const params = new URLSearchParams(window.location.search)
  const fromQuery = params.get('invite')
  if (fromQuery) {
    setStoredPendingInviteCode(fromQuery)
    setStoredPendingSlot(params.get('slot'))
    return
  }

  if (window.location.pathname === PARENT_ENROLL_PATH) {
    const stored = getStoredPendingInviteCode()
    if (stored) return
  }
}
