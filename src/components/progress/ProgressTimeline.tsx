import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { downloadProgressPhoto } from '../../lib/api/uploadProgressPhoto'
import type { ProgressLog } from '../../lib/api/progressLogs'
import { splitProgressNote } from '../../lib/progressLogDisplay'
import { cn } from '../../lib/cn'
import { WavyImageFrame } from '../common/WavyImageFrame'
import { AlertMessage, EmptyState, MaterialIcon } from '../ui'

interface ProgressTimelineProps {
  logs: ProgressLog[]
  emptyTitle: string
  emptyDescription: string
  error?: string | null
  /** Author line in the card header. Defaults to the instructor's name. */
  authorFor?: (log: ProgressLog) => string
  /** Extra context after the time, e.g. the course name. */
  contextFor?: (log: ProgressLog) => string | null
  /** Badge on the right of the card header. */
  badgeFor?: (log: ProgressLog) => ReactNode
  /** Role-specific actions (cheer, remove) in the card footer. */
  footerFor: (log: ProgressLog) => ReactNode
}

interface DayGroup {
  key: string
  label: string
  logs: ProgressLog[]
}

function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

function dayLabel(date: Date): string {
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  const long = date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
  if (localDayKey(date) === localDayKey(today)) return `Today · ${long}`
  if (localDayKey(date) === localDayKey(yesterday)) return `Yesterday · ${long}`
  return date.getFullYear() === today.getFullYear()
    ? long
    : date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })
}

function groupByDay(logs: ProgressLog[]): DayGroup[] {
  const groups: DayGroup[] = []
  for (const log of logs) {
    const created = new Date(log.createdAt)
    const key = localDayKey(created)
    const last = groups[groups.length - 1]
    if (last?.key === key) last.logs.push(log)
    else groups.push({ key, label: dayLabel(created), logs: [log] })
  }
  return groups
}

function PrivatePhoto({ childId, reference, alt, onPreview }: {
  childId: string
  reference: string
  alt: string
  onPreview: (src: string) => void
}) {
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let disposed = false
    let url = ''
    downloadProgressPhoto(childId, reference).then(blob => {
      if (disposed) return
      url = URL.createObjectURL(blob)
      setSrc(url)
    }).catch(() => {
      if (!disposed) setFailed(true)
    })
    return () => {
      disposed = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [childId, reference, attempt])

  if (failed) return (
    <button type="button" className="min-h-11 text-sm text-primary underline"
      onClick={() => { setFailed(false); setAttempt(value => value + 1) }}>
      Retry loading {alt}
    </button>
  )
  if (!src) return <span role="status" className="text-sm text-on-surface-variant">Loading photo…</span>
  return (
    <button type="button" aria-label={`Preview ${alt}`} onClick={() => onPreview(src)}
      className="w-full cursor-zoom-in rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-800 focus-visible:ring-offset-2">
      <WavyImageFrame src={src} alt={alt} />
    </button>
  )
}

/** Day-grouped progress feed shared by the instructor and parent student views. */
export function ProgressTimeline({
  logs,
  emptyTitle,
  emptyDescription,
  error,
  authorFor,
  contextFor,
  badgeFor,
  footerFor,
}: ProgressTimelineProps) {
  const [preview, setPreview] = useState<{
    logId: string
    photoIndex: number
    src: string
    title: string
    photoCount: number
  } | null>(null)
  const [downloadingPhoto, setDownloadingPhoto] = useState<string | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const closePreviewRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!preview) return
    const previousOverflow = document.body.style.overflow
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    document.body.style.overflow = 'hidden'
    closePreviewRef.current?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreview(null)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
      previouslyFocused?.focus()
    }
  }, [preview])

  async function downloadPhoto(src: string, key: string) {
    setDownloadingPhoto(key)
    setDownloadError(null)
    try {
      const response = await fetch(src)
      if (!response.ok) throw new Error('Photo download failed')
      const photo = await response.blob()
      const objectUrl = URL.createObjectURL(photo)
      const extension = photo.type.split('/')[1]?.split(';')[0]?.replace('jpeg', 'jpg') || 'jpg'
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = `student-progress-${key}.${extension}`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
    } catch {
      setDownloadError('Could not download this photo. Please try again.')
    } finally {
      setDownloadingPhoto(null)
    }
  }

  const groups = useMemo(() => groupByDay(logs), [logs])

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Progress timeline</h2>
      </div>

      {error ? <AlertMessage>{error}</AlertMessage> : null}

      {groups.length === 0 ? (
        <EmptyState
          title={logs.length === 0 ? emptyTitle : 'Nothing matches this filter'}
          description={logs.length === 0 ? emptyDescription : 'Try another filter.'}
        />
      ) : (
        <ol className="flex flex-col gap-4">
          {groups.map((group) => (
            <li key={group.key}>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{group.label}</h3>
              <ol className="ml-2 flex flex-col gap-3 border-l-2 border-slate-200 pl-4">
                {group.logs.map((log) => {
                  const time = new Date(log.createdAt).toLocaleTimeString(undefined, {
                    hour: 'numeric',
                    minute: '2-digit',
                  })
                  const note = splitProgressNote(log.note)
                  const title = note.title || (log.photoUrl ? 'Progress photo' : 'Session update')
                  const photos = log.photoUrls.length ? log.photoUrls : log.photoUrl ? [log.photoUrl] : []
                  const context = contextFor?.(log)
                  return (
                    <li key={log.id} className="relative">
                      <span
                        aria-hidden
                        className="absolute -left-[23px] top-5 size-3 rounded-full border-2 border-white bg-sky-700 ring-2 ring-slate-200"
                      />
                      <article className="flex flex-col gap-2.5 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm sm:p-4">
                        <header className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-sky-700">
                              <MaterialIcon name={log.photoUrl ? 'photo_camera' : 'sticky_note_2'} size={18} />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">{authorFor?.(log) ?? log.instructorName}</p>
                              <p className="truncate text-xs text-slate-500">
                                <time dateTime={log.createdAt}>{time}</time>
                                {photos.length ? ` · ${photos.length} ${photos.length === 1 ? 'Photo' : 'Photos'}` : ' · Note'}
                                {context ? ` · ${context}` : ''}
                              </p>
                            </div>
                          </div>
                          {badgeFor?.(log)}
                        </header>

                        <div>
                          <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
                          {note.body ? <p className="mt-1 text-sm leading-relaxed text-slate-600">{note.body}</p> : null}
                        </div>

                        {photos.length ? (
                          <div className={cn(
                            'mx-auto grid w-full gap-2',
                            photos.length > 1 ? 'max-w-md grid-cols-2' : 'max-w-xs grid-cols-1',
                          )}>
                            {photos.map((photo, index) => (
                              <PrivatePhoto
                                key={`${log.id}-${index}-${photo}`}
                                childId={log.childId}
                                reference={photo}
                                alt={`${title} photo ${index + 1}`}
                                onPreview={src => {
                                  setPreview({ logId: log.id, photoIndex: index, src, title, photoCount: photos.length })
                                  setDownloadError(null)
                                }}
                              />
                            ))}
                          </div>
                        ) : null}

                        <footer className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                          {footerFor(log)}
                        </footer>
                      </article>
                    </li>
                  )
                })}
              </ol>
            </li>
          ))}
        </ol>
      )}
      {preview ? createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${preview.title} photo preview`}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/95 overflow-y-auto overscroll-contain px-4 pt-[calc(4rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))]"
          onClick={() => setPreview(null)}
        >
          <button
            ref={closePreviewRef}
            type="button"
            aria-label="Close photo preview"
            onClick={() => setPreview(null)}
            className="absolute right-4 top-[calc(0.5rem+env(safe-area-inset-top))] z-10 inline-flex size-11 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-sm transition hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:right-7"
          >
            <MaterialIcon name="close" size={24} />
          </button>
          <div className="my-auto flex w-full flex-col items-center gap-4" onClick={(event) => event.stopPropagation()}>
            <div className="max-w-full" style={{ width: 'min(92vw, 106.6vh)' }}>
              <WavyImageFrame
                src={preview.src}
                alt={`${preview.title} ${preview.photoIndex + 1}`}
                className="drop-shadow-[0_20px_60px_rgba(0,0,0,0.45)]"
              />
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 text-white">
              <span className="text-sm text-white/80">Photo {preview.photoIndex + 1} of {preview.photoCount}</span>
              <button
                type="button"
                disabled={downloadingPhoto === `${preview.logId}-${preview.photoIndex}`}
                onClick={() => void downloadPhoto(preview.src, `${preview.logId}-${preview.photoIndex}`)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/15 px-4 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/25 disabled:opacity-60"
              >
                <MaterialIcon name="download" size={18} />
                {downloadingPhoto === `${preview.logId}-${preview.photoIndex}` ? 'Preparing…' : 'Download photo'}
              </button>
            </div>
            {downloadError ? <p role="alert" className="text-sm text-rose-200">{downloadError}</p> : null}
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  )
}
