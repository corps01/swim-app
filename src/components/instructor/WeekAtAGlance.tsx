import { useStudentWords } from '../../contexts/useStudentWords'
import { useCallback, useLayoutEffect, useState } from 'react'
import { useAppPath } from '../../hooks/useAppPath'
import { useCalendarQuery } from '../../hooks/useCalendarQuery'
import { fetchInstructorSessions, type InstructorSession } from '../../lib/api/schedule'
import { fetchSessionCompletions, sessionId, type SessionCompletion } from '../../lib/api/sessionCompletion'
import { calendarDateLabel, calendarWeekStart, shiftCalendarDate } from '../../lib/instructorCalendar'
import { clockLabel, zoneLabel } from '../../lib/scheduleText'
import { exactRosterPath } from '../../lib/sessionRoster'
import { formatDeviceCalendarDateKey } from '../../lib/timeZone/calendar'
import { getDeviceTimeZone } from '../../lib/timeZone/device'
import { AlertMessage, EmptyState, MaterialIcon, StatusBadge } from '../ui'
import { ActionButton } from '../ui/ActionButton'
import { SkeletonRows } from '../ui/LoadingSkeleton'
import { SessionComplete } from './SessionComplete'

function nextAction(session: InstructorSession, completion: SessionCompletion | undefined, now: number) {
  if (session.cancelled) return null
  if (now < new Date(session.starts_at).getTime()) return 'View roster'
  if (now < new Date(session.ends_at).getTime()) return 'Take attendance'
  if (completion?.missing.attendance.length) return 'Finish attendance'
  return completion?.completed_at ? 'View roster' : 'Review roster'
}

/** Booked Sessions for the week around `date`, by day. Every row opens that exact roster. */
export function WeekAtAGlance({ date, courseId, locationId, returnTo, onSettled }: { date: string; courseId?: string; locationId?: string; returnTo?: string; onSettled?: (settled: boolean) => void }) {
  const words = useStudentWords()
  const { navigate } = useAppPath()
  const from = calendarWeekStart(date), to = shiftCalendarDate(from, 6)
  const [saved, setSaved] = useState<Record<string, SessionCompletion>>({})
  const load = useCallback(async () => {
    const [sessions, completions] = await Promise.all([fetchInstructorSessions(from, to, courseId), fetchSessionCompletions(from, to, courseId)])
    return { sessions, completions: new Map(completions.map(row => [sessionId(row), row])), loadedAt: Date.now() }
  }, [from, to, courseId])
  const key = `${from}:${courseId ?? ''}`
  const { data, error, loading, invalidate } = useCalendarQuery(key, load)
  // The page holds anything below this list until its height is final.
  useLayoutEffect(() => {
    onSettled?.(!loading)
    return () => onSettled?.(false)
  }, [loading, onSettled])

  if (error) return <div className="flex flex-col items-start gap-2"><AlertMessage>{error}</AlertMessage>
    <ActionButton variant="secondary" onClick={() => invalidate(candidate => candidate === key)}>Try again</ActionButton></div>
  if (!data) return <SkeletonRows label="Loading this week" count={4} />

  const booked = data.sessions.filter(session => session.students.length && (!locationId || session.facility_id === locationId || session.place === locationId))
  if (!booked.length) return <EmptyState icon="event_available" title="No bookings this week" />
  const today = formatDeviceCalendarDateKey()
  return <div className="flex flex-col gap-6">
    {[...new Set(booked.map(session => session.date))].map(day => <section key={day} aria-labelledby={`week-${day}`}>
      <h3 id={`week-${day}`} className="mb-3 text-base font-bold text-slate-900">
        {day === today ? 'Today · ' : ''}{calendarDateLabel(day, { weekday: 'long', month: 'short', day: 'numeric' })}
      </h3>
      <ul className="flat-list">{booked.filter(session => session.date === day).map(session => {
        const id = sessionId(session), completion = saved[id] ?? data.completions.get(id), count = session.students.length
        const action = nextAction(session, completion, data.loadedAt), path = exactRosterPath(session, returnTo)
        return <li key={id} className="flex flex-col gap-3">
          <a href={path} onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return; event.preventDefault(); navigate(path) }}
            className="-mx-2 flex min-h-11 items-center gap-3 rounded-lg px-2 py-1 hover:bg-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-slate-900">
                {clockLabel(session.start)} – {clockLabel(session.end)}{session.timezone !== getDeviceTimeZone() && ` ${zoneLabel(session.timezone, session.starts_at)}`}
                {session.cancelled ? <StatusBadge tone="danger">Cancelled</StatusBadge> : session.moved ? <StatusBadge tone="attention">Moved</StatusBadge> : null}
              </span>
              <span className="break-words text-sm text-slate-700">{session.course}</span>
              <span className="break-words text-sm text-slate-600">
                {session.place || 'Location not set'} · {count}{session.capacity ? ` of ${session.capacity}` : ''} {(session.capacity ?? count) === 1 ? words.one : words.many}
              </span>
              {action && <span className="text-sm font-semibold text-action">{action}</span>}
            </span>
            <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-slate-500" />
          </a>
          <SessionComplete compact session={session} completion={completion} onChange={next => setSaved(current => ({ ...current, [id]: next }))} />
        </li>
      })}</ul>
    </section>)}
  </div>
}
