import { useEffect, useRef, useState, type FormEvent } from 'react'
import { fetchAudienceOptions, fetchChannelSetup, saveDraft, type Audience } from '../../lib/api/messageAudiences'
import type { Announcement, AnnouncementChannel } from '../../lib/api/messages'
import { useLoaded } from '../../hooks/useLoaded'
import { formatAppError } from '../../lib/errors'
import { AlertMessage, Input } from '../ui'
import { ActionButton } from '../ui/ActionButton'
import { CheckboxField } from '../ui/CheckboxField'
import { SkeletonRows } from '../ui/LoadingSkeleton'
import { TextArea } from '../ui/TextArea'
import { audienceFrom, choiceFrom } from './audienceChoice'
import { keepWording, type Kept } from './keptWording'
import { AudiencePicker } from './AudiencePicker'
import { LoadError } from './LoadError'
import { outsideChannels, setupNote } from './messageLabels'

/** Saves a draft, then opens its preview. Nothing is sent from here. */
export function AnnouncementForm({ draft, audience, onSaved, onDirty }: {
  draft?: Announcement; audience?: Audience; onSaved: (draft: Announcement, review: boolean) => void; onDirty: (dirty: boolean) => void
}) {
  const { data: options, error: failed, reload } = useLoaded('options', fetchAudienceOptions), { data: setup } = useLoaded('setup', fetchChannelSetup)
  const [kept] = useState(() => { const wording = (window.history.state as { wording?: Kept } | null)?.wording; return wording && wording.draft === draft?.id ? wording : undefined })
  const [id] = useState(() => kept?.id ?? draft?.id ?? crypto.randomUUID())
  const [title, setTitle] = useState(kept?.title ?? draft?.title ?? ''), [body, setBody] = useState(kept?.body ?? draft?.body ?? '')
  const [channels, setChannels] = useState<AnnouncementChannel[]>(kept?.channels ?? draft?.channels ?? ['push', 'email']), [choice, setChoice] = useState(() => kept?.choice ?? choiceFrom(audience))
  const [touched, setTouched] = useState(Boolean(kept)), [busy, setBusy] = useState(false), [error, setError] = useState(''), working = useRef(false)
  useEffect(() => { onDirty(touched); return () => onDirty(false) }, [touched, onDirty])
  useEffect(() => {
    if (!touched || busy) return
    const timer = window.setTimeout(() => keepWording({ draft: draft?.id, id, title, body, channels, choice }), 500)
    return () => window.clearTimeout(timer)
  }, [touched, busy, draft?.id, id, title, body, channels, choice])
  const change = <T,>(set: (value: T) => void) => (value: T) => { setTouched(true); setError(''); set(value) }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (working.current) return
    const review = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') !== 'draft', target = audienceFrom(choice)
    if (!target) return setError(choice.kind === 'courses' ? 'Choose at least one course.' : choice.kind === 'selected' ? 'Choose at least one family.' : choice.kind === 'location' ? 'Choose a location.' : 'Choose a course and a Session.')
    if (!title.trim() || !body.trim()) return setError('Add a title and a message.')
    working.current = true; setBusy(true); setError('')
    try {
      const saved = await saveDraft({ id, title, body, channels, audience: target })
      onDirty(false)
      keepWording()
      onSaved(saved, review)
    } catch (cause) { setError(formatAppError(cause)); working.current = false; setBusy(false) }
  }
  if (failed && !options) return <LoadError error={failed} retry={reload} />
  if (!options) return <SkeletonRows label="Loading your families" count={4} />
  return <form noValidate className="grid min-w-0 max-w-3xl gap-6" aria-busy={busy} onSubmit={event => void save(event)}>
    <AudiencePicker options={options} choice={choice} onChange={change(setChoice)} />
    <Input label="Title" value={title} maxLength={120} required onChange={event => change(setTitle)(event.target.value)} />
    <TextArea label="Message" rows={7} maxLength={2000} required value={body} onChange={event => change(setBody)(event.target.value)} />
    <fieldset className="grid min-w-0"><legend className="text-label-md">Send by</legend>
      <p className="mt-1 text-sm text-slate-600">It always goes to the app. A channel only reaches families who allow it.</p>
      {outsideChannels.map(item => <CheckboxField key={item.id} checked={channels.includes(item.id)} onChange={on => change(setChannels)(on ? [...channels, item.id] : channels.filter(value => value !== item.id))}>
        {item.label}{setupNote(item.id, setup) && <span className="block text-xs text-slate-600">{setupNote(item.id, setup)}</span>}</CheckboxField>)}
    </fieldset>
    {error && <AlertMessage>{error}</AlertMessage>}
    <div className="flex flex-wrap gap-2">
      <ActionButton type="submit" value="review" disabled={busy}>{busy ? 'Saving…' : 'Preview message'}</ActionButton>
      <ActionButton type="submit" value="draft" variant="secondary" disabled={busy}>Save draft</ActionButton>
    </div>
  </form>
}
