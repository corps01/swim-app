import { useEffect, useState } from 'react'
import { ParentShell } from '../../components/navigation/ParentShell'
import { SignedDocumentHistory } from '../../components/parent/SignedDocumentHistory'
import { AlertMessage, Button } from '../../components/ui'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { fetchChildFormHistory, fetchFormSubmissionReview, type ChildFormHistoryItem } from '../../lib/api/forms'
import { fetchParentSwimmers } from '../../lib/api/swimmers'
import { parentSwimmerPath, PARENT_SWIMMERS_PATH } from '../../lib/appNavigation'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import type { SwimmerRosterEntry } from '../../lib/swimmers'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'

interface ParentDocumentHistoryPageProps {
  childId: string
  onNavigate: (path: string) => void
}

export function ParentDocumentHistoryPage({ childId, onNavigate }: ParentDocumentHistoryPageProps) {
  const { user } = useAuth()
  const { goBack } = useAppPath()
  const [swimmer, setSwimmer] = useState<SwimmerRosterEntry | null>(null)
  const [records, setRecords] = useState<ChildFormHistoryItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        if (!user?.id) throw new Error('Sign in to view document history.')
        const swimmers = await fetchParentSwimmers(user.id)
        const child = swimmers.find((row) => row.id === childId) ?? null
        if (!child) throw new Error('This student is not available on your account.')
        const history = await fetchChildFormHistory(childId)
        if (cancelled) return
        setSwimmer(child)
        setRecords(history)
      } catch (err) {
        if (!cancelled) setError(formatAppError(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [childId, user?.id, retry])

  async function downloadDocument(submissionId: string) {
    if (downloadingId) return
    setDownloadingId(submissionId)
    setDownloadError(null)
    setNotice(null)
    try {
      const review = await fetchFormSubmissionReview(submissionId)
      if (!review || review.childId !== childId) throw new Error('This signed document is unavailable. Reopen this page and try again.')
      const { downloadFormSubmissionPdf } = await import('../../services/budsPdfService')
      const instructorName = swimmer?.enrollments.find((enrollment) => enrollment.courseId === review.courseId)?.instructorName?.trim() || undefined
      const filename = await downloadFormSubmissionPdf(review, { instructorName })
      setNotice(`PDF ready: ${filename}`)
    } catch (err) {
      setDownloadError(formatAppError(err))
    } finally {
      setDownloadingId(null)
    }
  }

  return (
    <ParentShell
      activePath={PARENT_SWIMMERS_PATH}
      onNavigate={onNavigate}
      screenTitle="Document history"
      onBack={() => goBack(parentSwimmerPath(childId, { tab: 'waivers' }))}
    >
      <div className="pb-8 pt-4">
        {loading ? <SkeletonRows label="Loading document history" count={5} className="py-4" /> : error ? (
          <div className="flex flex-col gap-3">
            <AlertMessage>{parentErrorMessage(error)}</AlertMessage>
            <Button type="button" variant="secondary" onClick={() => { setLoading(true); setError(null); setRetry(value => value + 1) }}>Retry</Button>
          </div>
        ) : (
          <>
            <p className="mb-3 text-sm text-slate-600">Saved records for <span className="font-semibold text-slate-900">{swimmer?.firstName} {swimmer?.lastName}</span></p>
            <SignedDocumentHistory onForms={() => onNavigate(parentSwimmerPath(childId, { tab: 'waivers' }))} records={records} downloadingId={downloadingId} error={downloadError ? parentErrorMessage(downloadError) : downloadError} notice={notice} onDownload={(submissionId) => void downloadDocument(submissionId)} />
          </>
        )}
      </div>
    </ParentShell>
  )
}
