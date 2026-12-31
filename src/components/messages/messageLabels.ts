import { events, resolveEvent, type Role } from '../../../supabase/functions/_shared/notificationEvents'
import type { Audience, ChannelSetup } from '../../lib/api/messageAudiences'
import { messageKindLabel, type AnnouncementChannel, type DeliveryStatus } from '../../lib/api/messages'
import type { MessageChannel } from '../../lib/api/notificationPreferences'
import { clockLabel, sessionDateLabel } from '../../lib/scheduleText'
import type { StatusTone } from '../ui'

export const channelLabels: Record<MessageChannel, string> = { in_app: 'App', push: 'Push', email: 'Email', sms: 'Text' }
export const outsideChannels: { id: AnnouncementChannel; label: string }[] = [
  { id: 'push', label: 'Push notification' }, { id: 'email', label: 'Email' }, { id: 'sms', label: 'Text message' },
]
export const deliveryStates: Record<DeliveryStatus, [StatusTone, string]> = {
  pending: ['neutral', 'Waiting'], sent: ['positive', 'Sent'], delivered: ['positive', 'Delivered'],
  failed: ['danger', 'Failed'], skipped: ['neutral', 'Skipped'], cancelled: ['neutral', 'Cancelled'],
}

/** In the shared list, but nothing sends them yet. Remove a name here when a producer is added. */
const unsent = ['location_changed', 'balance_due', 'overdue', 'invoice_issued', 'seller_changed', 'security_changed', 'message', 'review', 'digest', 'offer_accepted', 'offer_declined', 'waitlist_removed']
export const isSentKind = (kind: string) => !unsent.includes(kind)
export const familyKinds = Object.keys(events).filter(kind => isSentKind(kind) && resolveEvent(kind, 'parent'))
  .map(kind => ({ kind, label: messageKindLabel(kind) })).sort((a, b) => a.label.localeCompare(b.label))
export const kindTitle = (kind: string, role: Role) => resolveEvent(kind, role)?.title ?? messageKindLabel(kind)

export const familyCount = (count: number) => `${count} ${count === 1 ? 'family' : 'families'}`
export function audienceLabel(audience: Audience & { course?: string; location?: string }): string {
  switch (audience.kind) {
    case 'families': return 'All families'
    case 'selected': return `${audience.family_ids.length} chosen ${audience.family_ids.length === 1 ? 'family' : 'families'}`
    case 'location': return audience.location ?? 'Location removed'
    case 'session': return `${audience.course ?? 'Course removed'} · ${sessionDateLabel(audience.date)} · ${clockLabel(audience.start)}`
    default: return audience.course ?? 'Course removed'
  }
}
export function setupNote(channel: MessageChannel, setup?: ChannelSetup): string | null {
  if (channel === 'in_app' || setup?.[channel] !== false) return null
  return `${{ push: 'Push notifications are', email: 'Email is', sms: 'Text messaging is' }[channel]} not set up, so nothing goes out this way yet.`
}

/** The same limits the sender uses (supabase/functions/_shared/channels.ts). */
const clip = (text: string, max: number) => {
  const line = text.replace(/\s*\n\s*/g, ' ').trim()
  return line.length > max ? line.slice(0, max - 1).trimEnd() + '…' : line
}
export function asSent(channel: MessageChannel, title: string, body: string): { title: string | null; body: string } {
  if (channel === 'push') return { title: clip(title, 65), body: clip(body, 178) }
  if (channel === 'sms') return { title: null, body: `Deep Goal: ${clip(title, 80)}. ${clip(body, 240)} [link] Reply STOP to opt out.` }
  return { title, body }
}
