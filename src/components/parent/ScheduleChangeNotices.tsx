import { scheduleRequest } from '../../lib/scheduleRequest'
import { SkeletonRows } from '../ui/LoadingSkeleton'
import { useCallback, useEffect, useState } from 'react'
import { Card, MaterialIcon } from '../ui'
import { fetchParentScheduleChangeNotifications, markScheduleChangeNotificationRead, type ParentScheduleChangeNotification } from '../../lib/api/scheduleChangeNotifications'
import { formatDeviceCalendarDateKey } from '../../lib/timeZone/calendar'
import { formatAppError } from '../../lib/errors'
import { calendarDateLabel } from '../../lib/instructorCalendar'
import { formatDaySpanLabel, formatTimeRange12h, formatTime12h, weekdayLong } from '../../lib/courseSchedule'
import { parentSwimmerCoursePath, PARENT_HOME_PATH } from '../../lib/appNavigation'

type NoticeGroup = ParentScheduleChangeNotification & { ids: string[]; days: number[] }

/** One weekly change is stored as a row per weekday, so matching rows show as a single notice. */
function groupNotices(items: ParentScheduleChangeNotification[]): NoticeGroup[] {
  const groups = new Map<string, NoticeGroup>()
  for (const item of items) {
    const key = item.sessionDate || !item.dayOfWeek ? item.id
      : JSON.stringify([item.childId, item.courseId, item.eventType, item.startTime, item.endTime, item.note, item.createdAt.slice(0, 10), Boolean(item.readAt)])
    const group = groups.get(key)
    if (group) {
      group.ids.push(item.id)
      if (item.dayOfWeek) group.days.push(item.dayOfWeek)
    } else groups.set(key, { ...item, ids: [item.id], days: item.dayOfWeek ? [item.dayOfWeek] : [] })
  }
  return [...groups.values()]
}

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

  async function markRead(item: NoticeGroup) {
    setBusyId(item.id)
    try {
      await markScheduleChangeNotificationRead(item.ids)
      setItems(current => current.map(row => item.ids.includes(row.id) ? { ...row, readAt: new Date().toISOString() } : row))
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
  const visibleItems = groupNotices(items.filter(item => (!item.sessionDate || item.sessionDate >= today) && !(unreadOnly && item.readAt))).slice(0, 6)
  if (!error && visibleItems.length === 0) return null

  return <section aria-label="Schedule updates" className="mb-4">
    <div className="mb-2 flex items-center justify-between gap-2"><h2 className="text-headline-sm text-on-surface">Schedule updates</h2>{error && <button type="button" onClick={() => void load()} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-primary underline">Retry</button>}</div>
    {error ? <p role="alert" className="mb-2 rounded-xl bg-error-container px-3 py-2 text-sm text-on-error-container">Couldn’t load schedule updates. {error}</p> : null}
    <ul className="grid gap-2" aria-live="polite">{visibleItems.map(item => {
      const title = item.isCancelled ? 'Session canceled'
        : item.eventType === 'session_restored' ? 'Usual schedule restored'
          : item.eventType === 'student_time_changed' ? 'Weekly time changed'
            : item.eventType === 'student_time_unassigned' ? 'Weekly time removed'
              : 'Session time changed'
      const time = item.startTime ? (item.endTime ? formatTimeRange12h(item.startTime, item.endTime) : formatTime12h(item.startTime)) : ''
      const timing = item.sessionDate
        ? calendarDateLabel(item.sessionDate, { weekday: 'long', month: 'short', day: 'numeric' })
        : item.days.length > 1 ? formatDaySpanLabel(item.days) : item.dayOfWeek ? `Every ${weekdayLong(item.dayOfWeek)}` : 'Weekly schedule'
      return <li key={item.id}><Card variant="outline" className={`gap-2 border-0 ${item.readAt ? 'bg-surface' : 'bg-primary/5'}`}>
        <div className="flex items-start gap-3"><MaterialIcon name={item.isCancelled ? 'event_busy' : 'event_available'} size={21} className={item.isCancelled ? 'mt-0.5 text-error' : 'mt-0.5 text-primary'}/><div className="min-w-0 flex-1">
          <p className="font-semibold text-on-surface">{title}</p>
          <p className="text-sm text-on-surface">{item.childName}: {timing}{time ? `, ${time}` : ''}</p>
          <p className="text-sm text-on-surface-variant">{item.courseName}</p>
          {item.note ? <p className="mt-1 text-sm text-on-surface-variant">{item.note}</p> : null}
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1"><button type="button" onClick={() => onNavigate(parentSwimmerCoursePath(item.childId, item.courseId, { from: childId ? undefined : PARENT_HOME_PATH }))} className="min-h-11 text-sm font-semibold text-primary underline">View course</button>{!item.readAt && <button type="button" disabled={busyId === item.id} onClick={() => void markRead(item)} className="min-h-11 text-sm font-semibold text-on-surface-variant underline">{busyId === item.id ? 'Saving…' : 'Mark as read'}</button>}</div>
        </div></div>
      </Card></li>
    })}</ul>
  </section>
}
