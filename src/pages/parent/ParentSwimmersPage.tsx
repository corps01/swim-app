import { useEffect, useState } from 'react'
import { consumeQuestionnaireSigned } from '../../lib/questionnaireNotice'
import { ParentShell } from '../../components/navigation/ParentShell'
import { ParentHomeSwimmerCard } from '../../components/home/ParentHomeSwimmerCard'
import { useAuth } from '../../hooks/useAuth'
import { useParentSwimmers } from '../../hooks/useParentSwimmers'
import {
  parentEnrollPath,
  parentSwimmerClassPath,
  parentSwimmerPath,
  PARENT_SWIMMERS_PATH,
} from '../../lib/appNavigation'
import { AlertMessage, EmptyState, MaterialIcon } from '../../components/ui'

interface ParentSwimmersPageProps {
  onNavigate: (path: string) => void
}

export function ParentSwimmersPage({ onNavigate }: ParentSwimmersPageProps) {
  const { user } = useAuth()
  const parentId = user?.id
  const { swimmers, loading, error } = useParentSwimmers(parentId)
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
      showEnrollCta
      onEnroll={() => onNavigate(parentEnrollPath())}
      screenTitle="Swimmers"
    >
      <div className="flex flex-col gap-4 pb-10 pt-3">
        <section>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Your swimmers</h2>
          <p className="mt-0.5 text-sm text-slate-600">Open a swimmer for progress, health notes, and forms.</p>
        </section>

        {error ? <AlertMessage>{error}</AlertMessage> : null}

        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Loading swimmers…</p>
        ) : swimmers.length === 0 ? (
          <EmptyState
            title="No swimmers yet"
            description="Add your first child with your instructor’s class code."
            action={
              <button
                type="button"
                onClick={() => onNavigate(parentEnrollPath())}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-cyan-700 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-800"
              >
                <MaterialIcon name="add" size={18} />
                Enroll child
              </button>
            }
          />
        ) : (
          <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {swimmers.map((swimmer) => (
              <li key={swimmer.id} className="min-w-0">
                <ParentHomeSwimmerCard
                  swimmer={swimmer}
                  onEnroll={(childId) => onNavigate(parentEnrollPath({ childId }))}
                  onOpenClass={(classId) =>
                    onNavigate(parentSwimmerClassPath(swimmer.id, classId, { from: PARENT_SWIMMERS_PATH }))
                  }
                  onViewActivity={() => onNavigate(parentSwimmerPath(swimmer.id))}
                />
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
