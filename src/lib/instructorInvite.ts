import { slotParamFromClock } from './classSchedule'
import { publicAppOrigin } from './env'

/** Parent enroll URL with `?invite=<CLASS_CODE>`. */
export function inviteLinkForClass(classCode: string): string {
  const origin = publicAppOrigin()
  const url = new URL('/enroll', origin)
  url.searchParams.set('invite', classCode.trim().toUpperCase())
  return url.toString()
}

/** Parent enroll URL that also reserves one time slot: `?invite=<CODE>&slot=<HHMM>`. */
export function inviteLinkForSlot(classCode: string, slotStart: string): string {
  const url = new URL(inviteLinkForClass(classCode))
  url.searchParams.set('slot', slotParamFromClock(slotStart))
  return url.toString()
}

/** Deck-friendly display for a 6-character class code. */
export function formatClassCodeDisplay(classCode: string): string {
  const normalized = classCode.trim().toUpperCase()
  if (normalized.length === 6) {
    return `${normalized.slice(0, 3)}-${normalized.slice(3)}`
  }
  return normalized
}
