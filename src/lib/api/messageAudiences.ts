import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'
import { saveAnnouncement, type Announcement, type AnnouncementAudience, type AnnouncementChannel } from './messages'

/** Migration 71 adds several courses and chosen families to the audiences in messages.ts. */
export type Audience = AnnouncementAudience | { kind: 'courses'; course_ids: string[] } | { kind: 'selected'; family_ids: string[] }
export interface AudienceOptions {
  /** Every family with an active student. */
  families: { id: string; name: string | null; students: string[] }[]
  courses: { id: string; name: string }[]
  locations: { id: string; name: string }[]
}
/** False when the last message on a channel was skipped because its provider is not set up. Null when nothing was sent yet. */
export type ChannelSetup = Record<AnnouncementChannel, boolean | null>

async function call<T>(name: string): Promise<T> {
  const { data, error } = await getSupabaseClient().rpc(name)
  if (error) throw new Error(formatAppError(error))
  return data as T
}
export const fetchAudienceOptions = () => call<AudienceOptions>('get_announcement_audiences')
export const fetchChannelSetup = () => call<ChannelSetup>('get_channel_setup')

export const announcementAudience = (announcement: Announcement) => announcement.audience as Audience & { course?: string; location?: string }
export const saveDraft = (draft: Pick<Announcement, 'id' | 'title' | 'body' | 'channels'> & { audience: Audience }) =>
  saveAnnouncement(draft as Parameters<typeof saveAnnouncement>[0])
