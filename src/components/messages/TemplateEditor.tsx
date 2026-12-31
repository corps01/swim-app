import { useEffect, useRef, useState } from 'react'
import { useAppPath } from '../../hooks/useAppPath'
import { useLoaded } from '../../hooks/useLoaded'
import { fetchChannelSetup } from '../../lib/api/messageAudiences'
import { fetchMessageTemplates, messageKindLabel, previewMessageTemplate, saveMessageTemplate, type MessageTemplate, type MessageTemplates, type TemplateChannel } from '../../lib/api/messages'
import type { MessageChannel } from '../../lib/api/notificationPreferences'
import { instructorMessagesPath } from '../../lib/appNavigation'
import { formatAppError } from '../../lib/errors'
import { AlertMessage, Field, Input, Switch } from '../ui'
import { ActionButton } from '../ui/ActionButton'
import { CheckboxField } from '../ui/CheckboxField'
import { SkeletonRows } from '../ui/LoadingSkeleton'
import { TextArea } from '../ui/TextArea'
import { WorkspaceTabs } from '../ui/WorkspaceTabs'
import { controlClass } from '../ui/styles'
import { LoadError } from './LoadError'
import { MessagePreview } from './MessagePreview'
import { channelLabels, setupNote } from './messageLabels'

/** Text and message leave together, with a short wait while typing. The last good preview stays on screen. */
function usePreview(kind: string, title: string, body: string) {
  const [preview, setPreview] = useState<{ title: string; body: string }>(), [error, setError] = useState('')
  useEffect(() => {
    let current = true
    const timer = window.setTimeout(() => {
      previewMessageTemplate(kind, title, body).then(next => { if (current) { setPreview(next); setError('') } },
        (cause: unknown) => { if (current) setError(formatAppError(cause)) })
    }, 350)
    return () => { current = false; window.clearTimeout(timer) }
  }, [kind, title, body])
  return { preview, error }
}

function Wording({ template, channel, placeholders, onSaved, onDirty }: {
  template: MessageTemplate; channel: TemplateChannel; placeholders: string[]; onSaved: (next: MessageTemplates) => void; onDirty: (dirty: boolean) => void
}) {
  const original = { title: channel.title ?? template.default.title, body: channel.body ?? template.default.body }
  const [title, setTitle] = useState(original.title), [body, setBody] = useState(original.body), [everywhere, setEverywhere] = useState(false)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('')
  const working = useRef(false), text = useRef<HTMLDivElement>(null)
  const { preview, error: problem } = usePreview(template.kind, title, body)
  const dirty = title !== original.title || body !== original.body, custom = channel.title != null || channel.body != null
  useEffect(() => { onDirty(dirty); return () => onDirty(false) }, [dirty, onDirty])
  async function save(next: { title: string; body: string }, done: string) {
    if (working.current) return
    working.current = true; setBusy(true); setError(''); setMessage('')
    const value = { title: next.title.trim() === template.default.title ? null : next.title, body: next.body.trim() === template.default.body ? null : next.body }
    try {
      let result: MessageTemplates | undefined
      for (const item of everywhere ? template.channels : [channel]) result = await saveMessageTemplate(template.kind, item.channel, { enabled: item.enabled, ...value })
      const saved = result?.kinds.find(item => item.kind === template.kind)?.channels.find(item => item.channel === channel.channel)
      setTitle(saved?.title ?? template.default.title); setBody(saved?.body ?? template.default.body)
      if (result) onSaved(result)
      setMessage(done)
    } catch (cause) { setError(formatAppError(cause)) } finally { working.current = false; setBusy(false) }
  }
  function insert(name: string) {
    const area = text.current?.querySelector('textarea')
    const from = area?.selectionStart ?? body.length, to = area?.selectionEnd ?? from, word = `{${name}}`
    setBody(body.slice(0, from) + word + body.slice(to))
    requestAnimationFrame(() => { area?.focus(); area?.setSelectionRange(from + word.length, from + word.length) })
  }
  return <form className="grid min-w-0 gap-6 lg:grid-cols-2 lg:gap-10" onSubmit={event => { event.preventDefault(); void save({ title, body }, 'Wording saved.') }}>
    <div className="grid min-w-0 content-start gap-4">
      <Input label="Title" value={title} maxLength={120} onChange={event => { setTitle(event.target.value); setMessage('') }} />
      <div ref={text}><TextArea label="Message" rows={8} maxLength={1500} value={body} onChange={event => { setBody(event.target.value); setMessage('') }} /></div>
      <div role="group" aria-label="Add a detail to the message">
        <p className="text-sm font-semibold">Add a detail</p>
        <div className="mt-1 flex flex-wrap gap-2">{placeholders.map(name => <button key={name} type="button" onClick={() => insert(name)}
          className="min-h-11 rounded-lg border border-control-border bg-surface px-3 text-sm text-primary hover:bg-surface-dim focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">{name === 'more' ? 'other dates' : name.replaceAll('_', ' ')}</button>)}</div>
        <p className="mt-2 text-sm text-slate-600">A line is left out when its details are empty. Gate codes stay on the Session page.</p>
      </div>
    </div>
    <div className="grid min-w-0 content-start gap-4">
      {problem ? <AlertMessage>{problem}</AlertMessage> : preview ? <MessagePreview channel={channel.channel} {...preview} /> : <SkeletonRows label="Loading preview" count={1} />}
      {(custom || dirty) && <p className="text-sm text-slate-600">Families who use Spanish get your own wording as you write it. The default wording is translated.</p>}
      <CheckboxField checked={everywhere} onChange={setEverywhere}>Use this wording for every channel</CheckboxField>
      {error && <AlertMessage>{error}</AlertMessage>}
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton type="submit" disabled={busy || Boolean(problem) || (!dirty && !everywhere)}>{busy ? 'Saving…' : 'Save wording'}</ActionButton>
        {(custom || dirty) && <ActionButton variant="ghost" disabled={busy} onClick={() => void save(template.default, 'Default wording restored.')}>Use default wording</ActionButton>}
        <p role="status" className="text-sm text-slate-600">{message}</p>
      </div>
    </div>
  </form>
}

export function TemplateEditor({ guard, onDirty }: { guard: (proceed: () => void) => void; onDirty: (dirty: boolean) => void }) {
  const { search, replace } = useAppPath()
  const query = new URLSearchParams(search), wanted = query.get('channel')
  const loaded = useLoaded('templates', fetchMessageTemplates), { data: setup } = useLoaded('setup', fetchChannelSetup)
  const [saved, setSaved] = useState<MessageTemplates>(), [switching, setSwitching] = useState(false), [error, setError] = useState('')
  const data = saved ?? loaded.data
  if (!data) return loaded.error ? <LoadError error={loaded.error} retry={loaded.reload} /> : <SkeletonRows label="Loading templates" count={4} />
  const template = data.kinds.find(item => item.kind === query.get('kind')) ?? data.kinds.find(item => item.kind === 'session_reminder') ?? data.kinds[0]
  const channel = template.channels.find(item => item.channel === wanted) ?? template.channels[0], label = channelLabels[channel.channel]
  const open = (kind: string, next: MessageChannel) => guard(() => replace(`${instructorMessagesPath('templates')}?${new URLSearchParams({ kind, channel: next })}`))
  async function enable(on: boolean) {
    setSwitching(true); setError('')
    try { setSaved(await saveMessageTemplate(template.kind, channel.channel, { enabled: on, title: channel.title, body: channel.body })) } catch (cause) { setError(formatAppError(cause)) } finally { setSwitching(false) }
  }
  const note = setupNote(channel.channel, setup)
  return <div className="grid min-w-0 gap-5">
    <div className="grid gap-3 sm:grid-cols-2 sm:items-end lg:gap-10">
      <Field id="template-kind" label="Message"><select id="template-kind" className={controlClass} value={template.kind} onChange={event => open(event.target.value, channel.channel)}>
        {data.kinds.map(item => ({ kind: item.kind, name: messageKindLabel(item.kind) })).sort((a, b) => a.name.localeCompare(b.name)).map(item => <option key={item.kind} value={item.kind}>{item.name}</option>)}</select></Field>
      <WorkspaceTabs id="template-channel" label="Channel" active={channel.channel} className="auto-cols-fr grid-flow-col" onSelect={next => open(template.kind, next)}
        items={template.channels.map(item => ({ id: item.channel, label: channelLabels[item.channel] }))} />
    </div>
    <div id="template-channel-panel" role="tabpanel" aria-labelledby={`template-channel-${channel.channel}`} className="grid min-w-0 gap-5">
      {channel.channel === 'in_app' ? <p className="text-sm text-slate-600">Shown in each family’s inbox.</p>
        : <div className="flex min-h-11 items-center justify-between gap-4 sm:justify-start">
          <div className="min-w-0"><p className="font-semibold">Send this by {label.toLowerCase()}</p>{note && <p className="text-sm text-slate-600">{note}</p>}</div>
          <Switch label={`Send this by ${label.toLowerCase()}`} checked={channel.enabled} disabled={switching} onChange={on => void enable(on)} />
        </div>}
      {error && <AlertMessage>{error}</AlertMessage>}
      <Wording key={`${template.kind}|${channel.channel}`} template={template} channel={channel} placeholders={data.placeholders} onSaved={setSaved} onDirty={onDirty} />
    </div>
  </div>
}
