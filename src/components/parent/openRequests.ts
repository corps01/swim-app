import { useEffect, useState } from 'react'
import { fetchOpenBookings } from '../../lib/api/bookingRequests'
import { fetchMyCourseWaitlist } from '../../lib/api/courseWaitlist'
import { fetchMyScheduleRequests } from '../../lib/api/schedule'
import { bookingPaymentPath, PARENT_WAITLIST_PATH } from '../../lib/appNavigation'
import { parentBookingsPath } from '../../lib/familySchedule'
import { clockLabel, instantLabel, weekdayLabel, whenLabel } from '../../lib/scheduleText'

export interface OpenRequest {
  id: string
  kind: 'offer' | 'payment' | 'waiting'
  children: string[]
  title: string
  detail: string
  path: string
}

/** Everything a family is waiting on or must answer, across weekly bookings, dated requests and waitlist offers. */
async function loadOpenRequests(parentId: string): Promise<OpenRequest[]> {
  // My bookings, Payments and My waitlists report load failures; these rows are only shortcuts to them.
  const [bookings, changes, waitlist] = await Promise.all([
    fetchOpenBookings(parentId).catch(() => []), fetchMyScheduleRequests().catch(() => []), fetchMyCourseWaitlist().catch(() => []),
  ])
  const pending = changes.filter(row => row.status === 'pending' && row.items.length)
  // A weekly request also has a booking for checkout. Show it once until there is something to pay.
  const grouped = new Set(pending.flatMap(row => row.items.map(item => item.booking_id)))
  const offers = waitlist.filter(row => row.status === 'offered' && !row.requested && row.offer_expires_at && new Date(row.offer_expires_at).getTime() > Date.now())
  return [
    ...offers.map((row): OpenRequest => ({
      id: row.id, kind: 'offer', children: [row.child_id], path: PARENT_WAITLIST_PATH,
      title: `A place is held for ${row.child_name} until ${instantLabel(row.offer_expires_at!, row.timezone || 'UTC')}`,
      detail: [row.course_name, row.day_of_week && row.slot_start_time && `${weekdayLabel(row.day_of_week)}s · ${clockLabel(row.slot_start_time)}`].filter(Boolean).join(' · '),
    })),
    ...bookings.filter(row => !grouped.has(row.id)).map((row): OpenRequest => {
      const waiting = row.status === 'pending_review'
      return {
        id: row.id, kind: waiting ? 'waiting' : 'payment', children: row.swimmer_id ? [row.swimmer_id] : [], path: bookingPaymentPath(row.id),
        title: waiting ? 'Waiting for approval' : 'Approved: payment due',
        detail: `${row.swimmer_name} · ${row.details.course} · ${weekdayLabel(row.day_of_week)}s · ${clockLabel(row.slot_start_time)}`,
      }
    }),
    ...pending.map((row): OpenRequest => {
      const [first] = row.items
      return {
        id: row.id, kind: 'waiting', children: [...new Set(row.items.map(item => item.child))], path: parentBookingsPath({ view: 'requests', request: row.id }),
        title: row.kind === 'reschedule' ? 'Change waiting for approval' : 'Waiting for approval',
        detail: [[...new Set(row.items.map(item => item.student_name))].join(', '), first.course, whenLabel(first.after), row.items.length > 1 && `${row.items.length} times`].filter(Boolean).join(' · '),
      }
    }),
  ]
}

/** `version` changes when the surrounding page reloads its own data. Rows are undefined until the first load ends. */
export function useOpenRequests(parentId: string | undefined, version?: unknown): OpenRequest[] | undefined {
  const [result, setResult] = useState<{ parentId: string; rows: OpenRequest[] }>()
  useEffect(() => {
    if (!parentId) return
    let active = true
    const load = () => {
      if (document.visibilityState === 'visible') void loadOpenRequests(parentId).then(rows => { if (active) setResult({ parentId, rows }) })
    }
    load()
    document.addEventListener('visibilitychange', load)
    window.addEventListener('inbox-updated', load)
    return () => { active = false; document.removeEventListener('visibilitychange', load); window.removeEventListener('inbox-updated', load) }
  }, [parentId, version])
  return result && result.parentId === parentId ? result.rows : undefined
}
