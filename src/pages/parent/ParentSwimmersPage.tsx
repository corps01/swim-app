import { useStudentWords } from '../../contexts/useStudentWords'
import { scrollBehavior } from '../../lib/motion'
import { OpenBookingCards } from '../../components/parent/OpenBookingCards'
import { useOpenRequests } from '../../components/parent/openRequests'
import { InstructorSwimmersToolbar as StudentSearch } from '../../components/instructor/InstructorSwimmersToolbar'
import { parentErrorMessage } from '../../lib/errors'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useEffect, useState } from 'react'
import { clearSignedNotice, readSignedNotice } from '../../lib/questionnaireNotice'
import { ParentShell } from '../../components/navigation/ParentShell'
import { ParentHomeSwimmerCard } from '../../components/home/ParentHomeSwimmerCard'
import { useAuth } from '../../hooks/useAuth'
import { useParentSwimmers } from '../../hooks/useParentSwimmers'
import {
  parentCreateSwimmerPath,
  parentEditSwimmerPath,
  parentSwimmerPath,
  PARENT_SWIMMERS_PATH,
} from '../../lib/appNavigation'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { AlertMessage, EmptyState, MaterialIcon, Toast } from '../../components/ui'

interface ParentSwimmersPageProps {
  onNavigate: (path: string) => void
}

export function ParentSwimmersPage({ onNavigate }: ParentSwimmersPageProps) {
  const words = useStudentWords()
  const { user } = useAuth()
  const parentId = user?.id
  const { swimmers, loading, error, refresh } = useParentSwimmers(parentId)
  const requests = useOpenRequests(parentId, swimmers)
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const matches = swimmers.filter(student =>
    !query || `${student.firstName} ${student.lastName}`.toLowerCase().includes(query)
    || student.enrollments.some(row => row.courseName?.toLowerCase().includes(query)),
  )
  const [toast, setToast] = useState<string | null>(() => readSignedNotice())

  useEffect(() => {
    clearSignedNotice()
  }, [])

  useEffect(() => {
    const hash = window.location.hash.replace('#', '')
    if (!hash || loading) return
    document.getElementById(hash)?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })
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
      <div className="flex flex-col gap-4 pb-10 pt-5">
        <section className="flex flex-col gap-3 sm:flex-row sm:justify-end">
          <Button
            className="w-full sm:w-auto"
            leadingIcon={<MaterialIcon name="add" size={18} />}
            onClick={() => onNavigate(parentCreateSwimmerPath(PARENT_SWIMMERS_PATH))}
          >
            Add {words.one}
          </Button>
        </section>
        <StudentSearch familyView disabled={!loading && swimmers.length === 0} search={search} onSearchChange={setSearch} />

        {error ? <div className="space-y-2"><AlertMessage>{parentErrorMessage(error)}</AlertMessage><Button variant="secondary" onClick={() => void refresh()}>Retry {words.many}</Button></div> : null}

        {loading ? (
          <SkeletonCards label={`Loading ${words.many}`} layout="student" gridClassName="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4" />
        ) : error ? null : swimmers.length === 0 ? (
          <EmptyState
            title={`No ${words.many} yet`}
            description="Add yourself or a family member. You can choose a course next."
          />
        ) : matches.length === 0 ? (
          <div className="grid justify-items-center gap-3">
            <EmptyState title={`No matching ${words.many}`} description={`Try another ${words.one} or course name.`} />
            <Button variant="secondary" onClick={() => setSearch('')}>Clear search</Button>
          </div>
        ) : (
          <ul className="stagger flat-grid grid grid-cols-1 gap-x-10 md:grid-cols-2">
            {matches.map((swimmer) => (
              <li key={swimmer.id} className="min-w-0">
                <ParentHomeSwimmerCard swimmer={swimmer} waiting={requests?.some(row => row.children.includes(swimmer.id))}
                  onOpenSwimmer={() => onNavigate(parentSwimmerPath(swimmer.id))}
                  onEditSwimmer={() => onNavigate(parentEditSwimmerPath(swimmer.id))} />
              </li>
            ))}
          </ul>
        )}
        {!loading && <OpenBookingCards rows={requests} onNavigate={onNavigate} />}
      </div>

      <Toast message={toast} />
    </ParentShell>
  )
}
