import type { SessionIdentity } from './api/sessionCompletion'
import { instructorSessionPath } from './appNavigation'

/** Roster link for one exact Session. It keeps working after the Session moves, because it names where the weekly schedule first put it. */
export function exactRosterPath(session: SessionIdentity, from?: string): string {
  const path = instructorSessionPath(session.class_id, undefined, { from })
  return `${path}${path.includes('?') ? '&' : '?'}${new URLSearchParams({ session: session.base_date, start: session.base_start })}`
}
