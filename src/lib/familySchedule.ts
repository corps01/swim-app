import { parentErrorMessage, formatAppError } from './errors'
import { shiftCalendarDate } from './instructorCalendar'
import { fetchFamilySessions, fetchSessionOutcomes, type DescribedItem, type FamilySession, type RequestStatus, type ScheduleItem, type ScheduleKind, type SessionOpening, type SessionOutcome } from './api/schedule'
import { PARENT_BOOKINGS_PATH, parentSchedulePath, type SessionLink } from './appNavigation'
import { formatCalendarDateKey, isCalendarDateKey, isoWeekdayFromDateKey } from './timeZone/calendar'
import { clockLabel, sessionDateLabel, zoneLabel } from './scheduleText'
import type { StatusTone } from '../components/ui'

// ---- My bookings ----
export type BookingsView = 'upcoming' | 'requests' | 'courses' | 'history'
export interface BookingsQuery { view?: BookingsView; childId?: string; courseId?: string; weeks?: number; request?: string }
export function parentBookingsPath(options: BookingsQuery = {}) {
  const query = new URLSearchParams()
  if (options.view && options.view !== 'upcoming') query.set('view', options.view)
  if (options.childId) query.set('childId', options.childId)
  if (options.courseId) query.set('courseId', options.courseId)
  if (options.weeks && options.weeks > 4) query.set('weeks', String(options.weeks))
  if (options.request) query.set('request', options.request)
  return query.size ? `${PARENT_BOOKINGS_PATH}?${query}` : PARENT_BOOKINGS_PATH
}
export function parseBookings(search: string): BookingsQuery & { view: BookingsView; weeks: number } {
  const query = new URLSearchParams(search), view = query.get('view') as BookingsView, weeks = Number(query.get('weeks'))
  return {
    view: ['requests', 'courses', 'history'].includes(view) ? view : 'upcoming', weeks: weeks > 4 && weeks <= 28 ? Math.floor(weeks) : 4,
    childId: query.get('childId') ?? undefined, courseId: query.get('courseId') ?? undefined, request: query.get('request') ?? undefined,
  }
}

// ---- One booked Session ----
/** A moved Session keeps its link, so look on its usual day first and then around it. */
export async function fetchLinkedSession(link: SessionLink & { childId: string }): Promise<{ session?: FamilySession; outcome?: SessionOutcome }> {
  const match = (row: { class_id: string; child_id: string; base_date: string; base_start: string }) =>
    row.class_id === link.courseId && row.child_id === link.childId && row.base_date === link.date && row.base_start === link.start
  const [near, outcomes] = await Promise.all([fetchFamilySessions(link.date, link.date), fetchSessionOutcomes({ childId: link.childId })])
  const outcome = outcomes.find(row => match(row) && !row.corrected_at && !row.rebooked_at)
  const session = near.find(match) ?? (outcome?.kind === 'cancelled' ? undefined
    : (await fetchFamilySessions(shiftCalendarDate(link.date, -100), shiftCalendarDate(link.date, 100))).find(match))
  return { session, outcome }
}
/** Why a booked Session cannot be changed now, or null when it can. */
export function changeBlock(session: FamilySession, now = Date.now()): 'cancelled' | 'started' | 'requested' | 'deadline' | null {
  return session.cancelled ? 'cancelled' : new Date(session.starts_at).getTime() <= now ? 'started' : session.pending_request ? 'requested'
    : new Date(session.change_by).getTime() < now ? 'deadline' : null
}
export const rescheduleLink = (session: FamilySession) => parentSchedulePath({
  kind: 'reschedule', childId: session.child_id, courseId: session.class_id, session: { date: session.base_date, start: session.base_start } })
export function sessionStatus(session: FamilySession, now = Date.now()): { tone: StatusTone; label: string } | null {
  return session.cancelled ? { tone: 'danger', label: 'Cancelled' } : new Date(session.ends_at).getTime() <= now ? { tone: 'neutral', label: 'Finished' }
    : session.pending_request ? { tone: 'attention', label: 'Change requested' } : session.moved ? { tone: 'attention', label: 'Moved' }
      : session.one_time ? { tone: 'neutral', label: 'One time' } : null
}
export const timeRange = (row: { start: string; end: string; starts_at: string; timezone: string }) =>
  `${clockLabel(row.start)} – ${clockLabel(row.end)} ${zoneLabel(row.timezone, row.starts_at)}`

// ---- Requests ----
export const requestStatus: Record<RequestStatus, { tone: StatusTone; label: string }> = {
  pending: { tone: 'attention', label: 'Waiting for approval' }, approved: { tone: 'positive', label: 'Approved' },
  declined: { tone: 'neutral', label: 'Not approved' }, withdrawn: { tone: 'neutral', label: 'Withdrawn' },
}
export const kindLabel: Record<ScheduleKind, string> = { one_time: 'One-time Session', block: 'Block of dates', weekly: 'Weekly time', reschedule: 'Change of time' }

export function scheduleError(error: unknown): string {
  const message = formatAppError(error)
  return parentErrorMessage(message)
}

// ---- The change being put together. It lives in the URL, so back, refresh and shared history work. ----
/** `on` is a date, or a weekday from 1 to 7 for weekly times and blocks. */
export interface Pick { child: string; course: string; on: string; start: string }
export interface Draft {
  kind: ScheduleKind; childId?: string; courseId?: string; week?: string; from?: string; until?: string; review: boolean
  /** The Session or weekly time being replaced. */
  original?: { date?: string; day: number; start: string; weekly: boolean }
  picks: Pick[]
  /** Dates left out of a block, as child~date. */
  skip: string[]
}
const kinds: ScheduleKind[] = ['one_time', 'block', 'weekly', 'reschedule'], clock = /^\d{2}:\d{2}$/
const dateOr = (value: string | null) => isCalendarDateKey(value) ? value : undefined
export function parseDraft(search: string): Draft {
  const query = new URLSearchParams(search), start = query.get('start') ?? '', session = dateOr(query.get('session')), day = Number(query.get('day'))
  const kind = kinds.find(k => k === query.get('kind')) ?? (session || day ? 'reschedule' : 'one_time')
  const weekly = !session || query.get('scope') === 'weekly'
  const original = kind === 'reschedule' && clock.test(start) && (session || (day >= 1 && day <= 7))
    ? { date: session, day: session ? isoWeekdayFromDateKey(session) : day, start, weekly } : undefined
  const dated = kind === 'one_time' || Boolean(original && !weekly)
  return {
    kind, original, review: query.get('step') === 'review', childId: query.get('childId') ?? undefined, courseId: query.get('courseId') ?? undefined,
    week: dateOr(query.get('week')), from: dateOr(query.get('from')), until: dateOr(query.get('until')), skip: query.getAll('skip'),
    picks: query.getAll('pick').flatMap(value => {
      const [child, course, on, at] = value.split('~')
      return child && course && clock.test(at ?? '') && (dated ? isCalendarDateKey(on) : /^[1-7]$/.test(on)) ? [{ child, course, on, start: at }] : []
    }).slice(0, 20),
  }
}
export function draftPath(draft: Draft): string {
  const { original } = draft
  const base = parentSchedulePath({ kind: draft.kind, childId: draft.childId, courseId: draft.courseId, start: original?.start,
    ...(original?.date ? { session: { date: original.date, start: original.start } } : { day: original?.day }) })
  const query = new URLSearchParams(base.split('?')[1])
  if (original?.date && original.weekly) query.set('scope', 'weekly')
  for (const key of ['week', 'from', 'until'] as const) if (draft[key]) query.set(key, draft[key])
  for (const pick of draft.picks) query.append('pick', pickKey(pick))
  for (const skip of draft.skip) query.append('skip', skip)
  if (draft.review) query.set('step', 'review')
  return `${base.split('?')[0]}?${query}`
}
export const pickKey = (pick: Pick) => [pick.child, pick.course, pick.on, pick.start].join('~')
/** One Session per student, course and day: a second choice that day replaces the first. */
export function togglePick(picks: Pick[], pick: Pick, single = false): Pick[] {
  if (picks.some(p => pickKey(p) === pickKey(pick))) return picks.filter(p => pickKey(p) !== pickKey(pick))
  return [...picks.filter(p => !single && !(p.child === pick.child && p.course === pick.course && p.on === pick.on)), pick].slice(-20)
}
export function draftItems(draft: Draft, withSkips = true): ScheduleItem[] {
  const { original } = draft
  return draft.picks.map(pick => {
    const item: ScheduleItem = { child: pick.child, class: pick.course, start: pick.start, ...(pick.on.length > 1 ? { date: pick.on } : { day: Number(pick.on) }) }
    if (draft.kind === 'block') {
      const skip = withSkips ? draft.skip.filter(s => s.startsWith(pick.child + '~')).map(s => s.split('~')[1]).filter(d => isoWeekdayFromDateKey(d) === item.day).sort() : []
      return { ...item, from: draft.from, until: draft.until, ...(skip.length ? { skip } : {}) }
    }
    if (!original) return item
    return { ...item, from_class: pick.course, from_start: original.start, ...(original.weekly ? { from_day: original.day } : { from_date: original.date }) }
  })
}
export const skipKey = (item: DescribedItem) => `${item.child}~${item.date}`

// ---- Openings ----
/** Up to a year of openings, asked for in the server's 62-day pages. */
export async function fetchOpeningRange(load: (from: string, to: string) => Promise<SessionOpening[]>, from: string, until: string): Promise<SessionOpening[]> {
  const pages: Promise<SessionOpening[]>[] = []
  for (let start = from; start <= until && pages.length < 7; start = shiftCalendarDate(start, 63)) {
    const end = shiftCalendarDate(start, 62)
    pages.push(load(start, end < until ? end : until))
  }
  return (await Promise.all(pages)).flat()
}
/** Moving a Session frees the rest of its own day, so only its current time stays "already booked" for the student. */
export const openingProblem = (opening: SessionOpening, draft: Draft) => opening.problem === 'already_booked' && draft.original && opening.base_start !== draft.original.start
  && (draft.original.weekly ? isoWeekdayFromDateKey(opening.base_date) === draft.original.day : opening.base_date === draft.original.date) ? null : opening.problem
export interface WeeklyOption { day: number; start: string; end: string; dates: SessionOpening[] }
/** Weekly times that have openings, with the dates that are free. */
export function weeklyOptions(openings: SessionOpening[], draft: Draft): WeeklyOption[] {
  const options = new Map<string, WeeklyOption>()
  for (const opening of openings) {
    if (openingProblem(opening, draft)) continue
    const day = isoWeekdayFromDateKey(opening.base_date), key = `${day}~${opening.base_start}`
    const option = options.get(key) ?? { day, start: opening.base_start, end: opening.end, dates: [] }
    if (!opening.date || opening.date === opening.base_date) option.end = opening.end
    option.dates.push(opening)
    options.set(key, option)
  }
  return [...options.values()].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start))
}
/** Every date a block asks for, before any are left out. */
export function blockDates(draft: Draft, day: number): string[] {
  if (!draft.from || !draft.until || draft.until < draft.from) return []
  const dates: string[] = []
  for (let date = shiftCalendarDate(draft.from, (day - isoWeekdayFromDateKey(draft.from) + 7) % 7); date <= draft.until && dates.length < 54; date = shiftCalendarDate(date, 7)) dates.push(date)
  return dates
}
/** Seen from a sibling's chosen time: together, right after, or right before. */
export function adjacency(opening: { start: string; end: string }, chosen: { name: string; start: string; end?: string }[]): string | null {
  for (const other of chosen) {
    if (other.start === opening.start) return `Same time as ${other.name}`
    if (other.end === opening.start) return `Right after ${other.name}`
    if (other.start === opening.end) return `Right before ${other.name}`
  }
  return null
}
export const todayIn = (timezone: string, now = new Date()) => formatCalendarDateKey(now, timezone)
export const baseLabel = (pick: Pick) => `${sessionDateLabel(pick.on)} · ${clockLabel(pick.start)}`
