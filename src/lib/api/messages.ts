import { resolveEvent } from '../../../supabase/functions/_shared/notificationEvents'
import { formatAppError } from '../errors'
import { getSupabaseClient } from '../supabase'
import type { MessageChannel } from './notificationPreferences'

/** An instructor's messages to their own families (migration 69). A person's own settings are in notificationPreferences.ts. */
async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await getSupabaseClient().rpc(name, args)
  if (error) throw new Error(formatAppError(error))
  return data as T
}

// ---- Delivery history ----
/** `sent` means the provider took it. `delivered` appears only when the provider confirmed it. */
export type DeliveryStatus = 'pending' | 'sent' | 'delivered' | 'failed' | 'skipped' | 'cancelled'
export interface MessageDelivery {
  channel: MessageChannel; status: DeliveryStatus
  /** Why it waits, was skipped, cancelled or failed. Ready to show. */
  reason: string | null
  attempts: number; at: string
  /** Set while it is pending: after quiet hours, or the next retry. */
  next_attempt_at: string | null
}
export interface MessageRecord {
  id: string; kind: string; title: string; body: string | null; created_at: string
  family: { id: string; name: string | null }; student: string | null; course: string | null
  announcement_id: string | null; deliveries: MessageDelivery[]
}
export interface MessageCursor { before: string; id: string }
export interface MessageHistoryFilter { status?: DeliveryStatus; kind?: string; familyId?: string; announcementId?: string; cursor?: MessageCursor | null; limit?: number }
/** Newest first. Pass `next` back as `cursor` for the following page. Null means there are no more. */
export async function fetchMessageHistory(filter: MessageHistoryFilter = {}): Promise<{ rows: MessageRecord[]; next: MessageCursor | null }> {
  const page = await call<{ rows: (Omit<MessageRecord, 'title'> & { title: string | null })[]; next: MessageCursor | null }>('get_message_history', {
    p_status: filter.status ?? null, p_kind: filter.kind ?? null, p_family: filter.familyId ?? null, p_announcement: filter.announcementId ?? null,
    p_before: filter.cursor?.before ?? null, p_before_id: filter.cursor?.id ?? null, p_limit: filter.limit ?? 25 })
  return { ...page, rows: page.rows.map(row => ({ ...row, title: row.title ?? messageKindLabel(row.kind) })) }
}
/** The name of a kind as families see it, for filters and headings. */
export const messageKindLabel = (kind: string) => (resolveEvent(kind, 'parent') ?? resolveEvent(kind, 'instructor'))?.title ?? 'Update'

// ---- Templates and reminders ----
export interface TemplateChannel {
  channel: MessageChannel
  /** Off means families never get this kind on this channel. The inbox (in_app) is always on. */
  enabled: boolean
  /** Null uses the default. */
  title: string | null; body: string | null
}
export interface MessageTemplate { kind: string; default: { title: string; body: string }; channels: TemplateChannel[] }
export interface MessageTemplates {
  /** Written as {student}. A line is left out when all of its placeholders are empty. */
  placeholders: string[]
  reminders: SessionReminders
  kinds: MessageTemplate[]
}
export interface SessionReminders { '7d': boolean; '24h': boolean }
export const fetchMessageTemplates = () => call<MessageTemplates>('get_message_templates')
/** Leave title or body empty to use the default. Refuses unknown placeholders and saved gate codes. */
export const saveMessageTemplate = (kind: string, channel: MessageChannel, value: { enabled: boolean; title?: string | null; body?: string | null }) =>
  call<MessageTemplates>('save_message_template', { p_kind: kind, p_channel: channel, p_enabled: value.enabled, p_title: value.title || null, p_body: value.body || null })
/** Uses the instructor's next Session and a made-up student. Returns plain text: never insert it as HTML. */
export const previewMessageTemplate = (kind: string, title: string, body: string) =>
  call<{ title: string; body: string }>('preview_message_template', { p_kind: kind, p_title: title || null, p_body: body || null })
export const saveSessionReminders = (reminders: SessionReminders) =>
  call<SessionReminders>('set_session_reminders', { p_7d: reminders['7d'], p_24h: reminders['24h'] })

// ---- Announcements ----
/** Every announcement also reaches the inbox, so in_app is not a choice. */
export type AnnouncementChannel = Exclude<MessageChannel, 'in_app'>
export type AnnouncementAudience =
  | { kind: 'families' }
  | { kind: 'course'; course_id: string }
  /** date and start are the Session's base date and time. */
  | { kind: 'session'; course_id: string; date: string; start: string }
  /** Families with a Session there in the next 30 days. */
  | { kind: 'location'; location_id: string }
export interface Announcement {
  id: string; title: string; body: string; channels: AnnouncementChannel[]
  audience: AnnouncementAudience & { course?: string; location?: string }
  status: 'draft' | 'sent'
  /** Families it went to. Null while it is a draft. */
  recipients: number | null
  sent_at: string | null; created_at: string; updated_at: string
  /** Counts per channel once sent, such as { email: { sent: 4, skipped: 1 } }. */
  deliveries: Partial<Record<MessageChannel, Partial<Record<DeliveryStatus, number>>>> | null
}
export interface AnnouncementPreview {
  /** Pass this to sendAnnouncement. It stops matching when the text or the families change. */
  confirm: string
  recipients: number
  /** Families each channel would reach now, after their settings and confirmed contacts. */
  channels: Record<MessageChannel, number>
  families: { id: string; name: string | null; students: string[] }[]
}
export const fetchAnnouncements = () => call<Announcement[]>('get_announcements')
export const fetchAnnouncement = async (id: string) => (await call<Announcement[]>('get_announcements', { p_id: id }))[0] ?? null
/** Creates or updates a draft. Make the id once with crypto.randomUUID(), so a repeated save stays one draft. */
export const saveAnnouncement = (draft: Pick<Announcement, 'id' | 'title' | 'body' | 'channels'> & { audience: AnnouncementAudience }) =>
  call<Announcement>('save_announcement', { p_id: draft.id, p_title: draft.title, p_body: draft.body, p_audience: draft.audience, p_channels: draft.channels })
/** Deletes a draft. A sent announcement stays in the history. */
export const deleteAnnouncement = (id: string) => call<void>('delete_announcement', { p_id: id })
export const previewAnnouncement = (id: string) => call<AnnouncementPreview>('preview_announcement', { p_id: id })
/** Sends only to the signed-in instructor, on the draft's channels that are on in their own settings. Use a new key per tap, and the same one to retry. */
export const testAnnouncement = (id: string, key: string) =>
  call<{ channel: MessageChannel; status: DeliveryStatus; reason: string | null }[]>('test_announcement', { p_id: id, p_key: key })
/** Sends once. Repeating it returns the sent announcement. */
export const sendAnnouncement = (id: string, key: string, confirm: string) =>
  call<Announcement>('send_announcement', { p_id: id, p_key: key, p_confirm: confirm })
