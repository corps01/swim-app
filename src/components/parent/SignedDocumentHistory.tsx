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
    <section aria-labelledby="document-history-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 id="document-history-title" className="flex items-center gap-1.5 text-xl font-bold text-slate-900">
          <MaterialIcon name="history" size={20} className="text-sky-800" /> Document history
        </h1>
        <span className="text-xs text-slate-500">{records.length} saved {records.length === 1 ? 'record' : 'records'}</span>
      </div>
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
              <ol className="stagger flat-list">
                {group.records.map((record) => {
                  const date = signedDate(record.signedAt)
                  return (
                    <li key={record.id}>
                      <article className="flex flex-wrap items-center gap-3">
                        <div className="flex min-w-0 flex-1 basis-52 items-start gap-2">
                          <MaterialIcon name={record.daily ? 'health_and_safety' : 'description'} size={20} className="mt-0.5 shrink-0 text-sky-800" />
                          <div className="min-w-0 flex-1">
                            <h3 className="break-words text-sm font-bold text-slate-900">{record.daily ? 'Daily check-in' : record.title}</h3>
                            <p className="mt-0.5 text-xs text-slate-600">{[
                              record.courseName ?? 'Course unavailable',
                              record.sessionDate && `Session ${formatDateOnlyForDisplay(record.sessionDate)}`,
                              date && `Signed ${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}, ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`,
                            ].filter(Boolean).join(' · ')}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={downloadingId !== null}
                          aria-label={`Download PDF: ${record.daily ? 'Daily check-in' : record.title}, signed ${record.signedAt}`}
                          onClick={() => onDownload(record.id)}
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-sky-800 hover:bg-slate-100 disabled:opacity-50"
                        >
                          <MaterialIcon name="download" size={18} />
                          {downloadingId === record.id ? 'Preparing…' : 'PDF'}
                        </button>
                      </article>
                    </li>
                  )
                })}
              </ol>
            </section>
          ))}
          {visibleCount < records.length ? (
            <button type="button" onClick={() => setVisibleCount((count) => count + PAGE_SIZE)} className="min-h-11 rounded-lg border border-slate-200 text-sm font-semibold text-sky-800 hover:bg-slate-50">
              Load older records
            </button>
          ) : null}
        </div>
      )}
    </section>
  )
}
