import { useState } from 'react'
import { deleteProgressLog, type ProgressLog } from '../../../lib/api/progressLogs'
import { formatAppError } from '../../../lib/errors'
import { ProgressTimeline } from '../../../components/progress/ProgressTimeline'
import { MaterialIcon } from '../../../components/ui'

interface ActivityTabProps {
  logs: ProgressLog[]
  cheerCounts: Map<string, number>
  currentUserId: string | null
  onChanged: () => Promise<void>
}

export function ActivityTab({ logs, cheerCounts, currentUserId, onChanged }: ActivityTabProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function removeLog(logId: string) {
    setDeletingId(logId)
    setError(null)
    try {
      await deleteProgressLog(logId)
      setConfirmDeleteId(null)
      await onChanged()
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <ProgressTimeline
      logs={logs}
      error={error}
      emptyTitle="No progress logged yet"
      emptyDescription="Use Log progress after a session to post a note or photo for the parent."
      authorFor={(log) => (currentUserId === log.instructorId ? 'You' : log.instructorName)}
      footerFor={(log) => {
        const cheers = cheerCounts.get(log.id) ?? 0
        const mine = currentUserId === log.instructorId
        return (
          <>
            <p className="inline-flex items-center gap-1.5 text-sm text-slate-600">
              <MaterialIcon name="favorite" size={16} className="text-rose-500" filled={cheers > 0} />
              {cheers === 0 ? 'No cheers yet' : `${cheers} ${cheers === 1 ? 'cheer' : 'cheers'} from family`}
            </p>
            {mine ? (
              confirmDeleteId === log.id ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="h-8 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Keep
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === log.id}
                    onClick={() => void removeLog(log.id)}
                    className="h-8 rounded-lg bg-red-600 px-3 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                  >
                    {deletingId === log.id ? 'Removing…' : 'Remove log'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(log.id)}
                  className="h-8 rounded-lg px-3 text-sm font-semibold text-slate-500 hover:bg-slate-100 hover:text-red-700"
                >
                  Remove
                </button>
              )
            ) : null}
          </>
        )
      }}
    />
  )
}
