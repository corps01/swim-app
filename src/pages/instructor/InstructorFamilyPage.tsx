import { FamilyBillingTab } from '../../components/instructor/family/FamilyBillingTab'
import { FamilyMessages } from '../../components/instructor/family/FamilyMessages'
import { FamilyOverview } from '../../components/instructor/family/FamilyOverview'
import { FamilyPreview } from '../../components/instructor/family/FamilyPreview'
import { FamilySessions } from '../../components/instructor/family/FamilySessions'
import { PrivateNoteCard } from '../../components/instructor/PrivateNoteCard'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { AlertMessage, Button } from '../../components/ui'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { WorkspaceTabs } from '../../components/ui/WorkspaceTabs'
import { useAppPath } from '../../hooks/useAppPath'
import { useAuth } from '../../hooks/useAuth'
import { useLoaded } from '../../hooks/useLoaded'
import { fetchFamilyRecord } from '../../lib/api/families'
import { INSTRUCTOR_SWIMMERS_PATH, instructorFamilyPath, matchInstructorFamilyPath, type FamilyTab } from '../../lib/appNavigation'
import { formatAppError } from '../../lib/errors'

const tabs: { id: FamilyTab; label: string }[] = [
  { id: 'overview', label: 'Overview' }, { id: 'sessions', label: 'Sessions' }, { id: 'billing', label: 'Billing' },
  { id: 'notes', label: 'Notes' }, { id: 'messages', label: 'Messages' }, { id: 'preview', label: 'Family view' },
]

export default function InstructorFamilyPage() {
  const { user } = useAuth()
  const { pathname, navigate, replace, goBack } = useAppPath()
  const { parentId, tab } = matchInstructorFamilyPath(pathname) ?? { parentId: '', tab: 'overview' as const }
  const { data: family, error, reload } = useLoaded(parentId || null, () => fetchFamilyRecord(parentId))
  return <InstructorShell activeTab="swimmers" instructorName={user?.fullName ?? 'Instructor'} onNavigate={navigate} screenTitle="Family" onBack={() => goBack(INSTRUCTOR_SWIMMERS_PATH)}>
    <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-5 px-margin-screen pb-10 pt-5">
      {error && !family ? <div className="flex flex-col items-start gap-3"><AlertMessage>{formatAppError(error)}</AlertMessage><Button variant="secondary" onClick={reload}>Retry</Button></div>
        : !family ? <SkeletonCards layout="studentSummary" count={2} label="Loading family…" />
          : <>
            <header className="min-w-0 break-words"><h1 className="text-2xl font-bold tracking-tight text-slate-900">{family.name ?? 'Family'}</h1>
              <p className="text-sm text-slate-600">{family.students.map(student => student.first_name).join(', ')}{!family.linked && ' · Not currently enrolled'}</p></header>
            <WorkspaceTabs id="family-tab" label="Family record" items={tabs} active={tab} className="grid-cols-3 sm:grid-cols-6"
              onSelect={next => replace(instructorFamilyPath(parentId, next))} />
            <section id="family-tab-panel" role="tabpanel" aria-labelledby={`family-tab-${tab}`} className="min-w-0">
              {tab === 'overview' && <FamilyOverview family={family} onNavigate={navigate} />}
              {tab === 'sessions' && <FamilySessions parentId={parentId} onNavigate={navigate} />}
              {tab === 'billing' && <FamilyBillingTab family={family} onNavigate={navigate} />}
              {tab === 'notes' && user && <div className="grid gap-6">{family.students.filter(student => student.courses.length).map(student => <div key={student.id} className="flat-section grid min-w-0 gap-3">
                <h2 className="text-lg font-bold">{student.first_name} {student.last_name}</h2><PrivateNoteCard instructorId={user.id} childId={student.id} /></div>)}</div>}
              {tab === 'messages' && <FamilyMessages parentId={parentId} onNavigate={navigate} />}
              {tab === 'preview' && <FamilyPreview parentId={parentId} />}
            </section>
          </>}
    </div>
  </InstructorShell>
}
