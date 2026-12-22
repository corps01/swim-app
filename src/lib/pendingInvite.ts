import { completeInviteCode, parseInviteParams } from './courseInviteInput'
import { clockFromSlotParam } from './courseSchedule'

const PENDING_INVITE_SESSION_KEY = 'splashpass:pendingInviteCode'
const PENDING_SLOT_SESSION_KEY = 'splashpass:pendingInviteSlot'

/** `HHMM` slot from a time slot invite link, kept with the code through sign-in. */
export function getStoredPendingSlot(): string {
  const raw = sessionStorage.getItem(PENDING_SLOT_SESSION_KEY) ?? ''
  return clockFromSlotParam(raw)?.replace(':', '') ?? ''
}

export function setStoredPendingSlot(slot: string | null | undefined): void {
  const value = clockFromSlotParam(slot)?.replace(':', '') ?? ''
  if (/^\d{4}$/.test(value)) sessionStorage.setItem(PENDING_SLOT_SESSION_KEY, value)
  else sessionStorage.removeItem(PENDING_SLOT_SESSION_KEY)
}

export function getStoredPendingInviteCode(): string {
  const raw = sessionStorage.getItem(PENDING_INVITE_SESSION_KEY)
  return raw ? completeInviteCode(raw) : ''
}

export function setStoredPendingInviteCode(code: string): void {
  const normalized = completeInviteCode(code)
  if (!normalized) {
    clearStoredPendingInviteCode()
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
  const normalized = completeInviteCode(code)
  if (!normalized) return
  if (getStoredPendingInviteCode() === normalized) {
    clearStoredPendingInviteCode()
  }
}

/** Persist `?invite=` from the current URL for post-auth enrollment (any path). */
export function persistInviteFromCurrentUrl(): void {
  const params = new URLSearchParams(window.location.search)
  if (!params.has('invite')) return
  const invite = parseInviteParams(params)
  if (!invite) return clearStoredPendingInviteCode()
  setStoredPendingInviteCode(invite.code)
  setStoredPendingSlot(invite.slot)
}

export function readPendingInvite() {
  const params = new URLSearchParams(window.location.search)
  if (params.has('invite')) return parseInviteParams(params)
  const code = getStoredPendingInviteCode()
  return code ? { code, slot: clockFromSlotParam(getStoredPendingSlot()) } : null
}
