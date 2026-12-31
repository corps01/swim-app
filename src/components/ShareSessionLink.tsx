import { useState } from 'react'
import { useLoaded } from '../hooks/useLoaded'
import { fetchPublicSession } from '../lib/api/publicSession'
import { INSTRUCTOR_PUBLIC_PAGE_PATH, publicSessionPath, type SessionLink } from '../lib/appNavigation'
import { publicAppOrigin } from '../lib/env'
import { sessionDateLabel, clockLabel } from '../lib/scheduleText'
import { ActionButton } from './ui/ActionButton'
import { ActionLink } from './ui/ActionLink'
import { MaterialIcon } from './ui'

/** Copies or shares the public page of one upcoming Session. `link` names the Session by its base date and time.
    An instructor is told when a private course has no such page; everyone else sees nothing. */
export function ShareSessionLink({ link, instructor = false, onNavigate }: { link: SessionLink; instructor?: boolean; onNavigate?: (path: string) => void }) {
  const { data, error, reload } = useLoaded(`${link.courseId}|${link.date}|${link.start}`, () => fetchPublicSession(link))
  const [note, setNote] = useState('')
  if (error) return <div className="flex flex-wrap items-center gap-2 text-sm"><p>The share link could not be checked.</p><ActionButton variant="ghost" onClick={reload}>Try again</ActionButton></div>
  if (data === undefined) return <ActionButton variant="secondary" disabled>Copy link</ActionButton>
  if (data === null) return instructor ? <div className="grid justify-items-start gap-1 text-sm">
    <p className="text-slate-600">This Session has no public link. The course is not on your public page.</p>
    {onNavigate && <ActionButton variant="ghost" className="-ml-3" onClick={() => onNavigate(INSTRUCTOR_PUBLIC_PAGE_PATH)}>Public page settings</ActionButton>}
  </div> : null
  if (data.status === 'cancelled' || data.status === 'past') return null
  const url = publicAppOrigin() + publicSessionPath({ courseId: data.class_id, date: data.base_date, start: data.base_start })
  async function copy() {
    try { await navigator.clipboard.writeText(url); setNote('Link copied. It shows only public details.') } catch { setNote(url) }
  }
  async function share() {
    try { await navigator.share({ title: `${data!.course} · ${sessionDateLabel(data!.date)}, ${clockLabel(data!.start)}`, url }) } catch (cause) {
      // Closing the share sheet is not a failure.
      if (!(cause instanceof DOMException && cause.name === 'AbortError')) await copy()
    }
  }
  return <div className="grid min-w-0 gap-1.5">
    <div className="flex flex-wrap gap-2">
      <ActionButton variant="secondary" leadingIcon={<MaterialIcon name="link" size={18} />} onClick={() => void copy()}>Copy link</ActionButton>
      {typeof navigator.share === 'function' && <ActionButton variant="secondary" leadingIcon={<MaterialIcon name="share" size={18} />} onClick={() => void share()}>Share</ActionButton>}
      {instructor && <ActionLink href={url} target="_blank" rel="noopener">View public page</ActionLink>}
    </div>
    <p role="status" className="break-all text-sm text-slate-600">{note}</p>
  </div>
}
