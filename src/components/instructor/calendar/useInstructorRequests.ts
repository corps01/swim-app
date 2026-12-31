import { useCallback, useEffect, useState } from 'react'
import { fetchInstructorBookingRequests, watchBookings } from '../../../lib/api/bookingRequests'
import { fetchInstructorScheduleRequests } from '../../../lib/api/schedule'
import { formatAppError } from '../../../lib/errors'
import { mergeRequests, type PendingRequest } from '../../../lib/instructorRequests'

/** Requests waiting for the instructor, refreshed when bookings change and when the app regains focus. */
export function useInstructorRequests(instructorId: string, view: 'pending' | 'history' = 'pending') {
  const [state, setState] = useState<{ view: string; rows: PendingRequest[]; error: string } | null>(null)
  const [version, setVersion] = useState(0)
  const refresh = useCallback(() => setVersion(v => v + 1), [])
  useEffect(() => {
    if (!instructorId) return
    const stop = watchBookings(instructorId, true, refresh)
    window.addEventListener('refresh-bookings', refresh)
    window.addEventListener('focus', refresh)
    return () => { stop(); window.removeEventListener('refresh-bookings', refresh); window.removeEventListener('focus', refresh) }
  }, [instructorId, refresh])
  useEffect(() => {
    if (!instructorId) return
    let current = true
    void Promise.all([fetchInstructorBookingRequests(), fetchInstructorScheduleRequests(view === 'pending')]).then(([bookings, requests]) => {
      if (!current) return
      const pending = view === 'pending', all = mergeRequests(bookings, requests)
      const rows = all.filter(row => ((row.type === 'booking' ? row.booking.status === 'pending_review' : row.request.status === 'pending') === pending))
      setState({ view, rows: pending ? rows : rows.reverse(), error: '' })
    }).catch(error => { if (current) setState(old => ({ view, rows: old?.view === view ? old.rows : [], error: formatAppError(error) })) })
    return () => { current = false }
  }, [instructorId, view, version])
  const ready = state?.view === view ? state : null
  return { rows: ready?.rows ?? [], loading: !ready, error: ready?.error ?? '', refresh }
}
