import { useRef, useState } from 'react'
import { useLoaded } from '../../hooks/useLoaded'
import { announcementAudience, fetchChannelSetup } from '../../lib/api/messageAudiences'
import { previewAnnouncement, sendAnnouncement, testAnnouncement, type Announcement, type AnnouncementPreview } from '../../lib/api/messages'
import type { MessageChannel } from '../../lib/api/notificationPreferences'
import { instructorMessagesPath, NOTIFICATION_SETTINGS_PATH } from '../../lib/appNavigation'
import { formatAppError } from '../../lib/errors'
import { AlertMessage, EmptyState, MaterialIcon, Popup, SectionCard, StatusBadge } from '../ui'
import { ActionButton } from '../ui/ActionButton'
import { SkeletonRows } from '../ui/LoadingSkeleton'
import { LoadError } from './LoadError'
import { MessagePreview } from './MessagePreview'
import { audienceLabel, channelLabels, deliveryStates, familyCount, outsideChannels, setupNote } from './messageLabels'

const order: MessageChannel[] = ['in_app', 'push', 'email', 'sms']

function Recipients({ preview }: { preview: AnnouncementPreview }) {
  const row = (family: AnnouncementPreview['families'][number]) => <li key={family.id} className="break-words text-sm"><span className="font-semibold">{family.name ?? 'Family'}</span> <span className="text-slate-600">{family.students.join(', ')}</span></li>
  return <>
    <ul className="grid gap-1.5 sm:grid-cols-2 sm:gap-x-6">{preview.families.slice(0, 6).map(row)}</ul>
    {preview.families.length > 6 && <div className="-ml-3"><Popup title={`Goes to ${familyCount(preview.recipients)}`} trigger={open => <ActionButton variant="ghost" onClick={open}>See all {preview.recipients}</ActionButton>}>
      <ul className="grid gap-3">{preview.families.map(row)}</ul></Popup></div>}
  </>
}

/** Sends one test at a time. The key stays the same until a test goes out, so a retry is not a second test. */
function TestSend({ draft, onNavigate }: { draft: Announcement; onNavigate: (path: string) => void }) {
  const [result, setResult] = useState<Awaited<ReturnType<typeof testAnnouncement>>>(), [busy, setBusy] = useState<'send' | 'check'>(), [error, setError] = useState('')
  const key = useRef(''), working = useRef(false)
  async function run(kind: 'send' | 'check') {
    if (working.current) return
    working.current = true; setBusy(kind); setError('')
    if (kind === 'send' && (result || !key.current)) key.current = crypto.randomUUID()
    if (kind === 'send') setResult(undefined)
    try { setResult(await testAnnouncement(draft.id, key.current)) } catch (cause) { setError(formatAppError(cause)) } finally { working.current = false; setBusy(undefined) }
  }
  return <SectionCard title="Test" icon="science" action={<ActionButton variant="secondary" disabled={Boolean(busy)} onClick={() => void run('send')}>{busy === 'send' ? 'Sending…' : 'Send test to me'}</ActionButton>}>
    <div role="status" className="grid gap-2 text-sm">{result ? <>
      <p className="font-semibold">Test sent only to you.</p>
      <ul className="grid gap-1.5">{[...result].sort((a, b) => order.indexOf(a.channel) - order.indexOf(b.channel)).map(item => <li key={item.channel} className="flex flex-wrap items-center gap-2">
        <StatusBadge tone={deliveryStates[item.status][0]}>{channelLabels[item.channel]}: {deliveryStates[item.status][1]}</StatusBadge>{item.reason && <span className="text-slate-600">{item.reason === 'Off in their settings' ? 'Off in your settings' : item.reason}</span>}</li>)}</ul>
      <div className="-ml-3 flex flex-wrap">
        {result.some(item => item.status === 'pending') && <ActionButton variant="ghost" size="sm" disabled={Boolean(busy)} onClick={() => void run('check')}>{busy === 'check' ? 'Checking…' : 'Check again'}</ActionButton>}
        {result.some(item => item.reason === 'Off in their settings') && <ActionButton variant="ghost" size="sm" onClick={() => onNavigate(NOTIFICATION_SETTINGS_PATH)}>My notification settings</ActionButton>}
      </div>
    </> : <p className="text-slate-600">Uses the channels that are on in your own settings.</p>}</div>
    {error && <AlertMessage className="mt-3">{error}</AlertMessage>}
  </SectionCard>
}

export function AnnouncementReview({ draft, onEdit, onSent, onNavigate }: { draft: Announcement; onEdit: () => void; onSent: (sent: Announcement) => void; onNavigate: (path: string) => void }) {
  const { data: preview, error: failed, loading, reload } = useLoaded(`${draft.id}|${draft.updated_at}`, () => previewAnnouncement(draft.id)), { data: setup } = useLoaded('setup', fetchChannelSetup)
  const [asking, setAsking] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const working = useRef(false), [sendKey] = useState(() => crypto.randomUUID())
  async function send() {
    if (working.current || !preview) return
    working.current = true; setBusy(true); setError('')
    try { onSent(await sendAnnouncement(draft.id, sendKey, preview.confirm)) } catch (cause) {
      // The families or text may have changed since the count was shown, so it is loaded again before another try.
      setError(formatAppError(cause)); setAsking(false); setBusy(false); working.current = false; reload()
    }
  }
  if (!preview) return failed ? <LoadError error={failed} retry={reload} /> : <SkeletonRows label="Loading preview" count={4} />
  const count = familyCount(preview.recipients)
  return <div className="grid min-w-0 gap-6 lg:grid-cols-2 lg:gap-10">
    <div className="grid min-w-0 content-start gap-3">
      <h2 className="text-lg font-bold">What families see</h2>
      <MessagePreview channel="in_app" title={draft.title} body={draft.body} />
      {outsideChannels.filter(item => draft.channels.includes(item.id)).map(item => <MessagePreview key={item.id} channel={item.id} title={draft.title} body={draft.body} />)}
    </div>
    <div className="grid min-w-0 content-start gap-6">
      {preview.recipients === 0 ? <EmptyState icon="group_off" title="No families match" description="Choose another audience before sending." action={<ActionButton onClick={onEdit}>Edit message</ActionButton>} /> : <>
        <SectionCard title={`Goes to ${count}`} icon="groups" description={audienceLabel(announcementAudience(draft))}>
          <Recipients preview={preview} />
          <dl className="mt-4 grid gap-1.5 text-sm">{order.filter(item => item === 'in_app' || draft.channels.includes(item)).map(item => <div key={item} className="flex flex-wrap gap-x-2">
            <dt className="font-semibold">{channelLabels[item]}</dt>
            <dd className="min-w-0 text-slate-600">{setupNote(item, setup) ?? `${preview.channels[item]} of ${preview.recipients} can get it now`}</dd></div>)}</dl>
        </SectionCard>
        <TestSend draft={draft} onNavigate={onNavigate} />
      </>}
      {error && <AlertMessage>{error}</AlertMessage>}
      {preview.recipients > 0 && (asking ? <div role="group" aria-label="Confirm sending" className="grid gap-3 rounded-xl bg-slate-100 p-4 text-sm">
        <p className="flex items-start gap-2 font-semibold"><MaterialIcon name="campaign" size={20} className="shrink-0 text-slate-600" />Send “{draft.title}” to {count}? It can’t be taken back.</p>
        <div className="flex flex-wrap gap-2"><ActionButton disabled={busy || loading} onClick={() => void send()}>{busy ? 'Sending…' : `Send to ${count}`}</ActionButton>
          <ActionButton variant="ghost" autoFocus disabled={busy} onClick={() => setAsking(false)}>Not now</ActionButton></div>
      </div> : <div className="flex flex-wrap gap-2">
        <ActionButton disabled={loading} onClick={() => { setAsking(true); setError('') }}>Send to {count}</ActionButton>
        <ActionButton variant="secondary" onClick={onEdit}>Edit message</ActionButton>
      </div>)}
    </div>
  </div>
}

/** One sent announcement: what went out and how far each channel got. */
export function AnnouncementSent({ sent, reload, onNavigate }: { sent: Announcement; reload: () => void; onNavigate: (path: string) => void }) {
  const deliveries = sent.deliveries ?? {}, waiting = Object.values(deliveries).some(counts => counts?.pending)
  return <div className="grid min-w-0 gap-6 lg:grid-cols-2 lg:gap-10">
    <div className="grid min-w-0 content-start gap-3"><MessagePreview channel="in_app" title={sent.title} body={sent.body} /></div>
    <SectionCard title={`Sent to ${familyCount(sent.recipients ?? 0)}`} icon="task_alt" description={`${audienceLabel(announcementAudience(sent))} · ${new Date(sent.sent_at ?? sent.updated_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`}>
      <ul className="grid gap-2">{order.filter(channel => deliveries[channel]).map(channel => <li key={channel} className="flex flex-wrap items-center gap-2 text-sm"><span className="w-12 font-semibold">{channelLabels[channel]}</span>
        {Object.entries(deliveries[channel] ?? {}).map(([status, count]) => { const [tone, label] = deliveryStates[status as keyof typeof deliveryStates]; return <StatusBadge key={status} tone={tone}>{count} {label.toLowerCase()}</StatusBadge> })}</li>)}</ul>
      <div className="mt-4 flex flex-wrap gap-2">
        <ActionButton variant="secondary" onClick={() => onNavigate(`${instructorMessagesPath()}?announcement=${sent.id}`)}>See each family</ActionButton>
        {waiting && <ActionButton variant="ghost" onClick={reload}>Check again</ActionButton>}
        <ActionButton variant="ghost" onClick={() => onNavigate(instructorMessagesPath('new'))}>Write another</ActionButton>
      </div>
    </SectionCard>
  </div>
}
