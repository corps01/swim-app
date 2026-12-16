import { parentErrorMessage } from '../../lib/errors'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useEffect, useState } from 'react'
import { consumeQuestionnaireSigned } from '../../lib/questionnaireNotice'
import { ParentShell } from '../../components/navigation/ParentShell'
import { ParentHomeSwimmerCard } from '../../components/home/ParentHomeSwimmerCard'
import { useAuth } from '../../hooks/useAuth'
import { useParentSwimmers } from '../../hooks/useParentSwimmers'
import {
  parentCreateSwimmerPath,
  parentSwimmerPath,
  PARENT_SWIMMERS_PATH,
} from '../../lib/appNavigation'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { AlertMessage, EmptyState, MaterialIcon } from '../../components/ui'

interface ParentSwimmersPageProps {
  onNavigate: (path: string) => void
}

export function ParentSwimmersPage({ onNavigate }: ParentSwimmersPageProps) {
  const { user } = useAuth()
  const parentId = user?.id
  const { swimmers, loading, error, refresh } = useParentSwimmers(parentId)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    if (!consumeQuestionnaireSigned()) return
    setToast('Questionnaire signed.')
  }, [])

  useEffect(() => {
    const hash = window.location.hash.replace('#', '')
    if (!hash || loading) return
    document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [loading, swimmers])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  return (
    <ParentShell
      activePath={PARENT_SWIMMERS_PATH}
      onNavigate={onNavigate}
    >
      <div className="flex flex-col gap-4 pb-10 pt-3">
        <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mt-0.5 text-sm text-slate-600">Open a student for progress, health notes, and forms.</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(parentCreateSwimmerPath(PARENT_SWIMMERS_PATH))}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 self-start rounded-lg bg-sky-800 px-4 text-sm font-semibold text-white shadow-sm hover:bg-sky-800 sm:self-auto"
          >
            <MaterialIcon name="add" size={18} />
            Add student
          </button>
        </section>

        {error ? <div className="space-y-2"><AlertMessage>{parentErrorMessage(error)}</AlertMessage><Button variant="secondary" onClick={() => void refresh()}>Retry students</Button></div> : null}

        {loading ? (
          <SkeletonCards label="Loading students" layout="studentSummary" gridClassName="grid grid-cols-1 gap-4 lg:grid-cols-2" />
        ) : error ? null : swimmers.length === 0 ? (
          <EmptyState
            title="No students yet"
            description="Create a student profile now. You can join a course later with your instructor’s code."

          />
        ) : (
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {swimmers.map((swimmer) => (
              <li key={swimmer.id} className="min-w-0">
                <ParentHomeSwimmerCard swimmer={swimmer} onOpenSwimmer={() => onNavigate(parentSwimmerPath(swimmer.id))} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {toast ? (
        <div
          className="pointer-events-none fixed bottom-24 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-on-surface/95 px-4 py-2.5 text-label-sm font-semibold text-surface-container-lowest shadow-lg backdrop-blur md:bottom-8"
          role="status"
        >
          <MaterialIcon name="check_circle" size={16} className="text-secondary-container" filled />
          {toast}
        </div>
      ) : null}
    </ParentShell>
  )
}
