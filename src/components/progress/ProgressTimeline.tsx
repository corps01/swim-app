import { useMemo, useState, type ReactNode } from 'react'
import type { ProgressLog } from '../../lib/api/progressLogs'
import { splitProgressNote } from '../../lib/progressLogDisplay'
import { cn } from '../../lib/cn'
import { WavyImageFrame } from '../common/WavyImageFrame'
import { AlertMessage, EmptyState, MaterialIcon } from '../ui'

type ProgressFilter = 'all' | 'photos' | 'notes'

interface ProgressTimelineProps {
  logs: ProgressLog[]
  emptyTitle: string
  emptyDescription: string
  error?: string | null
  /** Author line in the card header. Defaults to the instructor's name. */
  authorFor?: (log: ProgressLog) => string
  /** Extra context after the time, e.g. the class name. */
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

/** Day-grouped progress feed shared by the instructor and parent swimmer views. */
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
  const [filter, setFilter] = useState<ProgressFilter>('all')

  const groups = useMemo(
    () =>
      groupByDay(
        logs.filter((log) => {
          if (filter === 'photos') return log.photoUrls.length > 0 || Boolean(log.photoUrl)
          if (filter === 'notes') return Boolean(log.note?.trim())
          return true
        }),
      ),
    [logs, filter],
  )

  const filters: { id: ProgressFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: logs.length },
    { id: 'photos', label: 'Photos', count: logs.filter((log) => log.photoUrls.length > 0 || log.photoUrl).length },
    { id: 'notes', label: 'Notes', count: logs.filter((log) => log.note?.trim()).length },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">Progress timeline</h2>
        <div role="group" aria-label="Filter activity" className="flex gap-1 rounded-xl bg-slate-100 p-1">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={cn(
                'h-8 rounded-lg px-3 text-sm font-semibold',
                filter === item.id ? 'bg-white text-cyan-800 shadow-sm' : 'text-slate-600 hover:text-slate-900',
              )}
            >
              {item.label} <span className="font-normal text-slate-500">{item.count}</span>
            </button>
          ))}
        </div>
      </div>

      {error ? <AlertMessage>{error}</AlertMessage> : null}

      {groups.length === 0 ? (
        <EmptyState
          title={logs.length === 0 ? emptyTitle : 'Nothing matches this filter'}
          description={logs.length === 0 ? emptyDescription : 'Try another filter.'}
        />
      ) : (
        <ol className="flex flex-col gap-6">
          {groups.map((group) => (
            <li key={group.key}>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{group.label}</h3>
              <ol className="ml-2 flex flex-col gap-4 border-l-2 border-slate-200 pl-5">
                {group.logs.map((log) => {
                  const time = new Date(log.createdAt).toLocaleTimeString(undefined, {
                    hour: 'numeric',
                    minute: '2-digit',
                  })
                  const note = splitProgressNote(log.note)
                  const title = note.title || (log.photoUrl ? 'Progress photo' : 'Deck update')
                  const photos = log.photoUrls.length ? log.photoUrls : log.photoUrl ? [log.photoUrl] : []
                  const context = contextFor?.(log)
                  return (
                    <li key={log.id} className="relative">
                      <span
                        aria-hidden
                        className="absolute -left-[27px] top-6 size-3 rounded-full border-2 border-white bg-cyan-700 ring-2 ring-slate-200"
                      />
                      <article className="flex flex-col gap-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                        <header className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-cyan-700">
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
                          <h4 className="font-semibold text-slate-900">{title}</h4>
                          {note.body ? <p className="mt-1 text-sm leading-relaxed text-slate-600">{note.body}</p> : null}
                        </div>

                        {photos.length ? (
                          <div className={cn('grid gap-3', photos.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1')}>
                            {photos.map((photo, index) => (
                              <WavyImageFrame key={`${log.id}-${index}`} src={photo} alt={`${title} ${index + 1}`} />
                            ))}
                          </div>
                        ) : null}

                        <footer className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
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
    </div>
  )
}
