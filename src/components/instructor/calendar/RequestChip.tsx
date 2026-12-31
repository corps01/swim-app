import { useAppPath } from '../../../hooks/useAppPath'
import { instructorRequestsPath } from '../../../lib/appNavigation'
import { requestLine, requestsForSession, type PendingRequest } from '../../../lib/instructorRequests'
import type { CalendarSession } from '../../../lib/instructorCalendar'
import { cn } from '../../../lib/cn'
import { MaterialIcon } from '../../ui'

/** Links a Session to the requests that would change it. */
export function RequestChip({ session, requests, className }: { session: CalendarSession; requests: PendingRequest[]; className?: string }) {
  const { navigate } = useAppPath()
  const rows = requestsForSession(session, requests)
  if (!rows.length) return null
  return <button type="button" onClick={() => navigate(instructorRequestsPath(rows.length === 1 ? { request: rows[0].id } : {}))}
    aria-label={`Review ${rows.length === 1 ? 'request' : `${rows.length} requests`}: ${rows.map(requestLine).join('; ')}`} title={rows.map(requestLine).join('\n')}
    className={cn('inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-action hover:bg-surface-container focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary', className)}>
    <MaterialIcon name="mark_email_unread" size={16} className="text-amber-700" />{rows.length} {rows.length === 1 ? 'request' : 'requests'}
  </button>
}
