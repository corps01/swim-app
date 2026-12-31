import { useStudentWords } from '../../contexts/useStudentWords'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { ProgressQueueList } from '../../components/instructor/ProgressQueueList'
import { AlertMessage, EmptyState, SectionCard } from '../../components/ui'
import { ActionButton } from '../../components/ui/ActionButton'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { useProgressQueue } from '../../hooks/useProgressQueue'
import { INSTRUCTOR_SWIMMERS_PATH } from '../../lib/appNavigation'
import { MAX_UNSENT } from '../../lib/progressOutbox'

export default function InstructorProgressQueuePage() {
  const words = useStudentWords()
  const { navigate, goBack } = useAppPath()
  const { user } = useAuth()
  const { notes, unsent, loading, failed, reload } = useProgressQueue()
  const drafts = notes.filter(note => note.state === 'draft'), posted = notes.filter(note => note.state === 'synced')
  const bytes = [...unsent, ...drafts].reduce((sum, note) => sum + note.photos.reduce((total, photo) => total + photo.blob.size, 0), 0)

  return <InstructorShell activeTab="swimmers" onNavigate={navigate} instructorName={user?.fullName ?? 'Instructor'} screenTitle="Saved progress notes" onBack={() => goBack(INSTRUCTOR_SWIMMERS_PATH)}>
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-margin-screen pb-10 pt-5">
      {loading ? <SkeletonCards count={2} label="Loading saved notes…" />
        : failed ? <AlertMessage>Notes saved on this device couldn’t be read. <ActionButton size="sm" variant="secondary" className="mt-2" onClick={reload}>Try again</ActionButton></AlertMessage>
          : !notes.length ? <EmptyState icon="cloud_done" title="No saved notes" description="Drafts and notes waiting to send appear here."
            action={<ActionButton onClick={() => navigate(INSTRUCTOR_SWIMMERS_PATH)}>Go to {words.many}</ActionButton>} />
            : <>
              {unsent.length ? <SectionCard title="Not sent" count={unsent.length} description="Kept on this device, also if you sign out."><ProgressQueueList notes={unsent} label="Notes not sent" /></SectionCard> : null}
              {drafts.length ? <SectionCard title="Drafts" count={drafts.length}><ProgressQueueList notes={drafts} label="Drafts" /></SectionCard> : null}
              {posted.length ? <SectionCard title="Recently posted" count={posted.length}><ProgressQueueList notes={posted} label="Posted notes" /></SectionCard> : null}
              {unsent.length + drafts.length ? <p className="flat-row text-sm text-slate-600">
                {unsent.length + drafts.length} of {MAX_UNSENT} saved{bytes ? `, using ${bytes < 1e5 ? 'under 0.1' : (bytes / 1e6).toFixed(1)} MB` : ''}.
              </p> : null}
            </>}
    </div>
  </InstructorShell>
}
