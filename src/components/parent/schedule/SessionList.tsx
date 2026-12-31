import type { FamilySession } from '../../../lib/api/schedule'
import { parentSessionPath } from '../../../lib/appNavigation'
import { changeBlock, rescheduleLink, sessionStatus, timeRange } from '../../../lib/familySchedule'
import { sessionDateLabel } from '../../../lib/scheduleText'
import { MaterialIcon, StatusBadge } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'

/** Booked Sessions. Each row opens its Session. */
export function SessionList({ sessions, onNavigate, single = false }: {
  sessions: FamilySession[]
  onNavigate: (path: string) => void
  /** Already on a page about one student and course. */
  single?: boolean
}) {
  return <ul className="flat-list">
    {sessions.map(session => {
      const status = sessionStatus(session), date = sessionDateLabel(session.date)
      return <li key={[session.child_id, session.class_id, session.base_date, session.base_start].join()} className="flex flex-wrap items-center gap-x-2">
        <button type="button" className="interactive-card flex min-h-11 min-w-0 flex-1 basis-full items-center sm:basis-56 gap-3 rounded-lg text-left"
          onClick={() => onNavigate(parentSessionPath({ childId: session.child_id, courseId: session.class_id, date: session.base_date, start: session.base_start }))}>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className={'font-semibold text-on-surface' + (session.cancelled ? ' line-through' : '')}>{date} · {timeRange(session)}</span>
              {status && <StatusBadge tone={status.tone}>{status.label}</StatusBadge>}
            </span>
            {!single && <span className="block break-words text-sm text-on-surface">{session.student} · {session.course}</span>}
            <span className="block break-words text-sm text-on-surface-variant">{session.place || 'Location to be confirmed'}</span>
            {session.note && <span className="block break-words text-sm text-on-surface-variant">{session.note}</span>}
          </span>
          <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-outline" />
        </button>
        {!changeBlock(session) && <ActionButton variant="ghost" size="sm" className="-ml-3 sm:ml-0" aria-label={`Reschedule ${session.student}, ${date}`}
          onClick={() => onNavigate(rescheduleLink(session))}>Reschedule</ActionButton>}
      </li>
    })}
  </ul>
}
