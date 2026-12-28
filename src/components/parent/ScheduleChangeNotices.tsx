import { scheduleRequest } from '../../lib/scheduleRequest'
import { SkeletonRows } from '../ui/LoadingSkeleton'
import { useCallback, useEffect, useState } from 'react'
import { Card, MaterialIcon } from '../ui'
import { fetchParentScheduleChangeNotifications, markScheduleChangeNotificationRead, type ParentScheduleChangeNotification } from '../../lib/api/scheduleChangeNotifications'
import { formatDeviceCalendarDateKey } from '../../lib/timeZone/calendar'
import { formatAppError } from '../../lib/errors'
import { calendarDateLabel } from '../../lib/instructorCalendar'
import { formatTime12h, weekdayLong } from '../../lib/courseSchedule'
import { parentSwimmerCoursePath, PARENT_HOME_PATH } from '../../lib/appNavigation'

export function ScheduleChangeNotices({ onNavigate, childId, unreadOnly = false }: {
  onNavigate: (path: string) => void
  childId?: string
  unreadOnly?: boolean
}) {
  const [items, setItems] = useState<ParentScheduleChangeNotification[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    setLoading(true)
    try {
      setItems(await fetchParentScheduleChangeNotifications(childId))
      setError('')
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setLoading(false)
    }
  }, [childId])
  useEffect(() => scheduleRequest(load), [load])
  useEffect(() => {
    const refreshVisibleNotices = () => {
      if (document.visibilityState === 'visible') void load()
    }
    const interval = window.setInterval(refreshVisibleNotices, 60_000)
    document.addEventListener('visibilitychange', refreshVisibleNotices)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refreshVisibleNotices)
    }
  }, [load])

  async function markRead(item: ParentScheduleChangeNotification) {
    setBusyId(item.id)
    try {
      await markScheduleChangeNotificationRead(item.id)
      setItems(current => current.map(row => row.id === item.id ? { ...row, readAt: new Date().toISOString() } : row))
      setError('')
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setBusyId('')
    }
  }

  if (loading && items.length === 0) return <SkeletonRows count={1} label="Loading schedule updates" />
  const today = formatDeviceCalendarDateKey()
  // A change to a day that has passed is no longer news.
  const visibleItems = items.filter(item => (!item.sessionDate || item.sessionDate >= today) && !(unreadOnly && item.readAt)).slice(0, 6)
  if (!error && visibleItems.length === 0) return null

  return <section aria-label="Schedule updates" className="mb-4">
    <div className="mb-2 flex items-center justify-between gap-2"><h2 className="text-headline-sm text-on-surface">Schedule updates</h2>{error && <button type="button" onClick={() => void load()} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-primary underline">Retry</button>}</div>
    {error ? <p role="alert" className="mb-2 rounded-xl bg-error-container px-3 py-2 text-sm text-on-error-container">Couldn’t load schedule updates. {error}</p> : null}
    <ul className="grid gap-2" aria-live="polite">{visibleItems.map(item => {
      const title = item.isCancelled ? 'Session canceled'
        : item.eventType === 'session_restored' ? 'Usual Session schedule restored'
          : item.eventType === 'student_time_changed' ? 'Recurring Session time changed'
            : item.eventType === 'student_time_unassigned' ? 'Recurring Session time removed'
              : 'Session time changed'
      const time = item.startTime ? ` · ${formatTime12h(item.startTime)}${item.endTime ? `–${formatTime12h(item.endTime)}` : ''}` : ''
      const timing = item.sessionDate
        ? calendarDateLabel(item.sessionDate, { weekday: 'long', month: 'short', day: 'numeric' })
        : item.dayOfWeek ? `Every ${weekdayLong(item.dayOfWeek)}` : 'Recurring schedule'
      return <li key={item.id}><Card variant="outline" className={`gap-2 border-0 ${item.readAt ? 'bg-surface' : 'bg-primary/5'}`}>
        <div className="flex items-start gap-3"><MaterialIcon name={item.isCancelled ? 'event_busy' : 'event_available'} size={21} className={item.isCancelled ? 'mt-0.5 text-error' : 'mt-0.5 text-primary'}/><div className="min-w-0 flex-1">
          <p className="font-semibold text-on-surface">{title} · {item.childName}</p>
          <p className="text-sm text-on-surface-variant">{item.courseName} · {timing}{time}</p>
          {item.note ? <p className="mt-1 text-sm text-on-surface-variant">{item.note}</p> : null}
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1"><button type="button" onClick={() => onNavigate(parentSwimmerCoursePath(item.childId, item.courseId, { from: childId ? undefined : PARENT_HOME_PATH }))} className="min-h-11 text-sm font-semibold text-primary underline">View Course schedule</button>{!item.readAt && <button type="button" disabled={busyId === item.id} onClick={() => void markRead(item)} className="min-h-11 text-sm font-semibold text-on-surface-variant underline">{busyId === item.id ? 'Saving…' : 'Mark as read'}</button>}</div>
        </div></div>
      </Card></li>
    })}</ul>
  </section>
}
