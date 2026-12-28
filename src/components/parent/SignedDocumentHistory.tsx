import { useState } from 'react'
import type { ChildFormHistoryItem } from '../../lib/api/forms'
import { formatDateOnlyForDisplay } from '../../lib/dateOnly'
import { Button, EmptyState, MaterialIcon } from '../ui'

interface SignedDocumentHistoryProps {
  records: ChildFormHistoryItem[]
  downloadingId: string | null
  error: string | null
  notice: string | null
  onForms: () => void
  onDownload: (submissionId: string) => void
}

const PAGE_SIZE = 10

function signedDate(value: string): Date | null {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

export function SignedDocumentHistory({ records, downloadingId, error, notice, onForms, onDownload }: SignedDocumentHistoryProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const groups = new Map<string, { label: string; records: ChildFormHistoryItem[] }>()
  for (const record of records.slice(0, visibleCount)) {
    const date = signedDate(record.signedAt)
    const key = date ? `${date.getFullYear()}-${date.getMonth()}` : 'unknown'
    const group = groups.get(key) ?? {
      label: date ? date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : 'Date unavailable',
      records: [],
    }
    group.records.push(record)
    groups.set(key, group)
  }

  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-4 sm:p-5 shadow-sm" aria-labelledby="document-history-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 id="document-history-title" className="flex items-center gap-1.5 text-xl font-bold text-slate-900">
          <MaterialIcon name="history" size={20} className="text-sky-800" /> Document history
        </h1>
        <span className="text-xs text-slate-500">{records.length} saved {records.length === 1 ? 'record' : 'records'}</span>
      </div>
      <p className="mt-2 text-sm text-slate-600">Signed course forms and daily check-ins, newest first. Each download uses that saved record’s answers and signature.</p>
      {error ? <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p> : null}
      {notice ? <p role="status" className="mt-3 break-words text-sm text-sky-800">{notice}</p> : null}
      {records.length === 0 ? (
        <EmptyState icon="description" className="mt-4" title="No signed records yet"
          description="Signed Course forms and daily check-ins will appear here."
          action={<Button onClick={onForms}>View forms</Button>} />
      ) : (
        <div className="mt-5 flex flex-col gap-5">
          {[...groups].map(([key, group]) => (
            <section key={key} aria-label={group.label}>
              <h2 className="mb-3 text-xs font-semibold text-slate-500">{group.label}</h2>
              <ol className="stagger ml-1 border-l-2 border-slate-200 pl-4">
                {group.records.map((record) => {
                  const date = signedDate(record.signedAt)
                  return (
                    <li key={record.id} className="relative pb-3 last:pb-0">
                      <span aria-hidden className="absolute -left-[23px] top-5 size-3 rounded-full border-2 border-white bg-sky-800" />
                      <article className="interactive-card rounded-xl bg-slate-50 p-4">
                        <div className="flex items-start gap-2">
                          <MaterialIcon name={record.daily ? 'health_and_safety' : 'description'} size={20} className="mt-0.5 shrink-0 text-sky-800" />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-slate-900">
                              <time dateTime={record.signedAt}>{date ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Signing date unavailable'}</time>
                            </p>
                            <p className="mt-1 text-xs font-semibold text-sky-800">{record.daily ? 'Daily check-in' : 'Signed course form'}</p>
                            {!record.daily && <h3 className="mt-1 break-words text-sm font-semibold text-slate-900">{record.title}</h3>}
                            <p className="mt-1 text-xs text-slate-600">{record.courseName ?? 'Course unavailable'}</p>
                            {record.sessionDate ? <p className="mt-1 text-xs text-slate-600">Session date: {formatDateOnlyForDisplay(record.sessionDate)}</p> : null}
                            {date ? <p className="mt-1 text-xs text-slate-500">Signed at {date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</p> : null}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={downloadingId !== null}
                          aria-label={`Download PDF: ${record.daily ? 'Daily check-in' : record.title}, signed ${record.signedAt}`}
                          onClick={() => onDownload(record.id)}
                          className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-sky-800 hover:bg-slate-100 disabled:opacity-50"
                        >
                          <MaterialIcon name="download" size={18} />
                          {downloadingId === record.id ? 'Preparing PDF…' : 'Download this record'}
                        </button>
                      </article>
                    </li>
                  )
                })}
              </ol>
            </section>
          ))}
          <p className="text-xs text-slate-500">Showing {Math.min(visibleCount, records.length)} of {records.length} saved records.</p>
          {visibleCount < records.length ? (
            <button type="button" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)} className="min-h-11 rounded-lg border border-slate-200 text-sm font-semibold text-sky-800 hover:bg-slate-50">
              Load older records
            </button>
          ) : (
            <p className="text-xs text-slate-500">You’ve reached the oldest saved record.</p>
          )}
        </div>
      )}
    </section>
  )
}
