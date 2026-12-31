import type { MessageChannel } from '../../lib/api/notificationPreferences'
import { asSent, channelLabels } from './messageLabels'

/** One message as a family gets it on one channel. Always plain text. */
export function MessagePreview({ channel, title, body }: { channel: MessageChannel; title: string; body: string }) {
  const sent = asSent(channel, title, body)
  return <section aria-label={`${channelLabels[channel]} preview`} className="min-w-0 rounded-2xl bg-surface-container-low p-card-padding">
    <p className="text-xs text-slate-600">{channel === 'in_app' ? 'In the app' : channelLabels[channel]}</p>
    {sent.title && <p className="mt-1 break-words font-semibold text-slate-900">{sent.title}</p>}
    <p className="mt-1 whitespace-pre-line break-words text-sm text-slate-700">{sent.body}</p>
  </section>
}
