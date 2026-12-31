import { useLoaded } from '../../../hooks/useLoaded'
import { fetchCoursePolicy, fetchFamilySessions } from '../../../lib/api/schedule'
import type { ParentEnrollment } from '../../../lib/api/swimmers'
import { parentSchedulePath } from '../../../lib/appNavigation'
import { parentBookingsPath, scheduleError } from '../../../lib/familySchedule'
import { shiftCalendarDate } from '../../../lib/instructorCalendar'
import { clockLabel, weekdayLabel } from '../../../lib/scheduleText'
import { formatDeviceCalendarDateKey } from '../../../lib/timeZone/calendar'
import { AlertMessage, SectionCard } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'
import { SkeletonRows } from '../../ui/LoadingSkeleton'
import { PolicyList } from './PolicyList'
import { SessionList } from './SessionList'

const shown = 5
/** One student's dated Sessions in one course, with the ways to change them. */
export function CourseSessions({ childId, courseId, enrollment, onNavigate }: { childId: string; courseId: string; enrollment: ParentEnrollment; onNavigate: (path: string) => void }) {
  const today = formatDeviceCalendarDateKey()
  const { data, error, loading, reload } = useLoaded([childId, courseId, today].join(), async () => {
    const [sessions, policy] = await Promise.all([fetchFamilySessions(shiftCalendarDate(today, -1), shiftCalendarDate(today, 60)), fetchCoursePolicy(courseId)])
    return { sessions: sessions.filter(row => row.child_id === childId && row.class_id === courseId && new Date(row.ends_at).getTime() > Date.now()), policy }
  }, true)
  return <>
    <SectionCard title="Upcoming Sessions">
      <div className="grid gap-4">
        {error && !data ? <div className="grid justify-items-start gap-2"><AlertMessage>{scheduleError(error)}</AlertMessage><ActionButton variant="secondary" size="sm" disabled={loading} onClick={reload}>Try again</ActionButton></div>
          : !data ? <SkeletonRows label="Loading Sessions" />
            : data.sessions.length ? <SessionList single sessions={data.sessions.slice(0, shown)} onNavigate={onNavigate} />
              : <p className="text-sm text-on-surface-variant">No Sessions in the next 60 days.</p>}
        <div className="flex flex-wrap gap-2">
          <ActionButton variant="secondary" onClick={() => onNavigate(parentSchedulePath({ childId, courseId, kind: 'one_time' }))}>Book another time</ActionButton>
          {enrollment.slotAssignments.map(slot => <ActionButton key={slot.dayOfWeek} variant="secondary"
            onClick={() => onNavigate(parentSchedulePath({ childId, courseId, kind: 'reschedule', day: slot.dayOfWeek, start: slot.slotStartTime }))}>Change {weekdayLabel(slot.dayOfWeek)}s {clockLabel(slot.slotStartTime)}</ActionButton>)}
          {data && data.sessions.length > shown && <ActionButton variant="ghost" onClick={() => onNavigate(parentBookingsPath({ childId, courseId }))}>See all Sessions</ActionButton>}
        </div>
      </div>
    </SectionCard>
    {data && <SectionCard title="Cancellation policy"><PolicyList policy={data.sessions[0]?.policy ?? data.policy} /></SectionCard>}
  </>
}
