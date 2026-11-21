import { slotParamFromClock } from './courseSchedule'
import { publicAppOrigin } from './env'

/** Parent enroll URL with `?invite=<COURSE_CODE>`. */
export function inviteLinkForCourse(courseCode: string): string {
  const origin = publicAppOrigin()
  const url = new URL('/enroll', origin)
  url.searchParams.set('invite', courseCode.trim().toUpperCase())
  return url.toString()
}

/** Parent enroll URL that also reserves one time slot: `?invite=<CODE>&slot=<HHMM>`. */
export function inviteLinkForSlot(courseCode: string, slotStart: string): string {
  const url = new URL(inviteLinkForCourse(courseCode))
  url.searchParams.set('slot', slotParamFromClock(slotStart))
  return url.toString()
}

/** Deck-friendly display for a 6-character course code. */
export function formatCourseCodeDisplay(courseCode: string): string {
  const normalized = courseCode.trim().toUpperCase()
  if (normalized.length === 6) {
    return `${normalized.slice(0, 3)}-${normalized.slice(3)}`
  }
  return normalized
}
