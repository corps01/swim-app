import type { AnnouncementChannel } from '../../lib/api/messages'
import type { choiceFrom } from './audienceChoice'

/** Unsaved wording stays on this history entry, so the browser's or phone's Back does not lose it. */
export interface Kept { draft?: string; id: string; title: string; body: string; channels: AnnouncementChannel[]; choice: ReturnType<typeof choiceFrom> }
export function keepWording(kept?: Kept) {
  try { window.history.replaceState({ ...window.history.state, wording: kept }, '', window.location.href) } catch { /* A browser may refuse many updates in a row. The next one saves it all. */ }
}
