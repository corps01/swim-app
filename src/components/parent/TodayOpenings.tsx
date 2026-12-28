import { timeZoneLabel } from '../../lib/timeZone/calendar'
import { useEffect, useState } from 'react'
import { fetchTodayOpenings, type TodayOpening } from '../../lib/api/openingAlerts'
import { markRead } from '../../lib/api/inbox'
import { bookingReviewPath } from '../../lib/appNavigation'
import { formatTimeRange12h, weekdayLong } from '../../lib/courseSchedule'
import { formatDateOnlyForDisplay } from '../../lib/dateOnly'
import type { SwimmerRosterEntry } from '../../lib/swimmers'
import { ActionButton as Button } from '../ui/ActionButton'

interface Props {
  parentId: string
  students: SwimmerRosterEntry[]
  focusedId: string | null
  navigate: (path: string) => void
}

export function TodayOpenings({parentId, students, focusedId, navigate}: Props) {
  const [rows, setRows] = useState<TodayOpening[]>([])
  useEffect(() => {
    let version = 0
    function refresh() {
      if (document.hidden) return
      const current = ++version
      void fetchTodayOpenings().then(data => {
        if (current === version) setRows(data)
      }).catch(() => {
        // A stale opening must never obscure or interrupt the family schedule.
        if (current === version) setRows([])
      })
    }
    refresh()
    const timer = window.setInterval(refresh, 60000)
    window.addEventListener('inbox-updated', refresh)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      version++
      window.clearInterval(timer)
      window.removeEventListener('inbox-updated', refresh)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [parentId])

  const matches = rows.flatMap(item => {
    const eligible = students.filter(student =>
      (!focusedId || focusedId === student.id) && item.students.includes(student.id) &&
      !student.enrollments.some(e => e.courseId === item.course && e.status !== 'inactive'))
    return eligible.length ? [{item, eligible}] : []
  })
  if (!matches.length) return null

  return (
    <section aria-label="New openings for your family" className="grid min-w-0 gap-3">
      <h3 className="text-headline-sm text-on-surface">New openings for your family</h3>
      <p className="text-sm text-on-surface-variant">Your instructors shared these waitlist matches. A place isn’t reserved.</p>
      {matches.map(({item, eligible}) => (
        <article key={item.notice} className="grid min-w-0 gap-2 break-words rounded-2xl border border-slate-200 bg-white p-4 text-sm">
          <h4 className="text-base font-bold text-on-surface">{item.name}</h4>
          <p>{[item.teacher, item.venue].filter(Boolean).join(' · ')}</p>
          <p>{weekdayLong(item.day)} · {formatTimeRange12h(item.starts,item.ends)} · {timeZoneLabel(item.timezone)}</p>
          <p className="text-on-surface-variant">Season starts {formatDateOnlyForDisplay(item.season)}</p>
          <div className="flex flex-wrap gap-2">
            {eligible.map(student => (
              <Button key={student.id} variant="secondary" onClick={() => {
                void markRead(parentId,item.notice).catch(() => { /* Keep the alert unread on failure. */ })
                navigate(bookingReviewPath(item.course,item.rule,item.starts,student.id))
              }}>Review for {student.firstName} {student.lastName}</Button>
            ))}
          </div>
        </article>
      ))}
    </section>
  )
}
