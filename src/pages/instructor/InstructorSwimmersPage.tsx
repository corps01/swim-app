import { useStudentWords } from '../../contexts/useStudentWords'
import { useMemo, useState } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { InstructorSwimmersToolbar } from '../../components/instructor/InstructorSwimmersToolbar'
import { InstructorSwimmerCard } from '../../components/instructor/InstructorSwimmerCard'
import { FamilyLink } from '../../components/instructor/FamilyLink'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { useInstructorCourses } from '../../hooks/useInstructorCourses'
import { useInstructorSwimmers } from '../../hooks/useInstructorSwimmers'
import {
  INSTRUCTOR_COURSES_PATH,
  INSTRUCTOR_SWIMMERS_PATH, INSTRUCTOR_MESSAGES_PATH, instructorMessagesPath,
  instructorSwimmerPath,
  instructorSwimmersPath,
  parseInstructorSwimmersCourseId,
} from '../../lib/appNavigation'
import type { InstructorSwimmerEntry } from '../../lib/api/instructorSwimmers'
import { SkeletonCards, SkeletonLine } from '../../components/ui/LoadingSkeleton'
import { AlertMessage, Button, EmptyState } from '../../components/ui'

interface InstructorSwimmersPageProps {
  onNavigate: (path: string) => void
}

export function InstructorSwimmersPage({ onNavigate }: InstructorSwimmersPageProps) {
  const words = useStudentWords()
  const { search: locationSearch } = useAppPath()
  const courseIdFromUrl = parseInstructorSwimmersCourseId(locationSearch)

  const { user } = useAuth()
  const instructorId = user?.id
  const instructorName = user?.fullName ?? 'Instructor'
  const { courses, loading: coursesLoading } = useInstructorCourses(instructorId)
  const { swimmers: enrollments, loading, error, refresh } = useInstructorSwimmers(courseIdFromUrl ?? undefined)
  const swimmers = useMemo(() => {
    const byChild = new Map<string, InstructorSwimmerEntry>()
    for (const entry of enrollments) {
      const label = entry.status === 'pending' ? `${entry.courseLabel} (pending)` : entry.courseLabel
      const existing = byChild.get(entry.childId)
      byChild.set(entry.childId, existing ? { ...existing, courseLabel: `${existing.courseLabel}, ${label}` } : { ...entry, courseLabel: label })
    }
    return [...byChild.values()].sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`))
  }, [enrollments])

  const filteredCourse = useMemo(
    () => (courseIdFromUrl ? courses.find((row) => row.id === courseIdFromUrl) : null),
    [courseIdFromUrl, courses],
  )

  const [search, setSearch] = useState('')

  const [searchCourse, setSearchCourse] = useState(courseIdFromUrl)
  if (searchCourse !== courseIdFromUrl) {
    setSearchCourse(courseIdFromUrl)
    setSearch('')
  }

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return swimmers.filter((entry) =>
      `${entry.firstName} ${entry.lastName} ${entry.parentName} ${entry.courseLabel}`
        .toLowerCase().includes(query),
    )
  }, [swimmers, search])

  const heading = filteredCourse ? filteredCourse.name : `All ${words.many}`
  const courseNotFound = courseIdFromUrl && !coursesLoading && !filteredCourse && courses.length > 0
  const studentCount = search.trim() ? `${filtered.length} of ${swimmers.length}` : String(swimmers.length)

  return (
    <InstructorShell activeTab="swimmers" onNavigate={onNavigate} instructorName={instructorName} screenTitle={heading}>
      <section aria-label={`${words.One} filters`} className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 space-y-2 bg-surface px-margin-screen pb-2 pt-4">
        {courseNotFound ? (
          <AlertMessage>That course wasn&apos;t found.</AlertMessage>
        ) : null}
          <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1">
            {loading ? <SkeletonLine label={`Loading ${words.one} count`} /> : !error && !courseNotFound ? (
              <p role="status" className="text-body-sm text-on-surface-variant">{studentCount} {swimmers.length === 1 ? words.one : words.many}</p>
            ) : null}
            {courseIdFromUrl ? (
              <Button variant="secondary" size="sm" onClick={() => onNavigate(INSTRUCTOR_SWIMMERS_PATH)}>Show all</Button>
            ) : null}
            <Button variant="secondary" size="sm" className="ml-auto" disabled={Boolean(courseIdFromUrl && coursesLoading)} onClick={() => onNavigate(filteredCourse ? `${instructorMessagesPath('new')}?course=${filteredCourse.id}` : INSTRUCTOR_MESSAGES_PATH)}>{filteredCourse || (courseIdFromUrl && coursesLoading) ? 'Message families' : 'Messages'}</Button>
          </div>
        <InstructorSwimmersToolbar
          search={search}
          onSearchChange={setSearch}
        />
      </section>

      {error ? (
        <div className="space-y-2 px-margin-screen pt-3">
          <AlertMessage>{error}</AlertMessage>
          <Button variant="secondary" onClick={() => void refresh()}>Retry {words.many}</Button>
        </div>
      ) : null}

      <section className="flex flex-col gap-3 px-margin-screen pt-4">
        {loading ? (
          <SkeletonCards label={`Loading ${words.many}`} layout="student" gridClassName="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4" />
        ) : error ? null : swimmers.length === 0 ? (
          <EmptyState icon="groups" title={filteredCourse ? `No ${words.many} in this course yet` : `No ${words.many} yet`} description="Share a course code so parents can enroll."
            action={<Button onClick={() => onNavigate(INSTRUCTOR_COURSES_PATH)}>Open courses</Button>} />
        ) : filtered.length === 0 ? (
          <EmptyState icon="search_off" title={`No ${words.many} found`} description={`Try another ${words.one}, parent or course name.`}
            action={<Button variant="secondary" onClick={() => setSearch('')}>Clear search</Button>} />
        ) : (
          <ul className="stagger flat-grid grid grid-cols-1 gap-x-10 md:grid-cols-2">
            {filtered.map((entry) => (
              <li key={entry.childId}>
                <InstructorSwimmerCard
                  entry={entry}
                  onOpen={() =>
                    onNavigate(
                      instructorSwimmerPath(entry.childId, {
                        from: courseIdFromUrl ? instructorSwimmersPath(courseIdFromUrl) : INSTRUCTOR_SWIMMERS_PATH,
                      }),
                    )
                  }
                />
                <div className="flex flex-wrap gap-x-4 pl-[52px]">{entry.families.map(family => <FamilyLink key={family.id} parentId={family.id} name={family.name} />)}</div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </InstructorShell>
  )
}
