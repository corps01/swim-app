import { useMemo, useState } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { InstructorSwimmersToolbar } from '../../components/instructor/InstructorSwimmersToolbar'
import { InstructorSwimmerCard } from '../../components/instructor/InstructorSwimmerCard'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { useInstructorCourses } from '../../hooks/useInstructorCourses'
import { useInstructorSwimmers } from '../../hooks/useInstructorSwimmers'
import {
  INSTRUCTOR_COURSES_PATH,
  INSTRUCTOR_SWIMMERS_PATH,
  instructorSwimmerPath,
  instructorSwimmersPath,
  parseInstructorSwimmersCourseId,
} from '../../lib/appNavigation'
import type { InstructorSwimmerEntry } from '../../lib/api/instructorSwimmers'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { Button, MaterialIcon } from '../../components/ui'

interface InstructorSwimmersPageProps {
  onNavigate: (path: string) => void
}

export function InstructorSwimmersPage({ onNavigate }: InstructorSwimmersPageProps) {
  const { search: locationSearch } = useAppPath()
  const courseIdFromUrl = parseInstructorSwimmersCourseId(locationSearch)

  const { user } = useAuth()
  const instructorId = user?.id
  const instructorName = user?.fullName ?? 'Instructor'
  const { courses } = useInstructorCourses(instructorId)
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

  const heading = filteredCourse ? filteredCourse.name : 'All students'
  const subheading = loading || error
    ? 'Search students, parents and courses'
    : filteredCourse
      ? `${swimmers.length} student${swimmers.length === 1 ? '' : 's'} in this course`
      : `${swimmers.length} student${swimmers.length === 1 ? '' : 's'} across your courses`

  return (
    <InstructorShell activeTab="swimmers" onNavigate={onNavigate} instructorName={instructorName} screenTitle={heading}>
      {courseIdFromUrl && filteredCourse ? (
        <div
          className="mx-margin-screen mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/20 bg-primary-fixed/25 px-4 py-3"
          role="status"
        >
          <p className="text-body-sm text-on-surface">
            Showing: <span className="font-bold text-primary">{filteredCourse.name}</span>
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="shrink-0 rounded-full"
            onClick={() => onNavigate(INSTRUCTOR_SWIMMERS_PATH)}
          >
            Show all
          </Button>
        </div>
      ) : null}

      <section className="px-margin-screen pb-stack-tight pt-stack-base">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-body-md text-on-surface-variant">{subheading}</p>
          </div>
        </div>
        {courseIdFromUrl && !loading && !filteredCourse && courses.length > 0 ? (
          <p className="mt-2 text-body-sm text-on-surface-variant">
            That course wasn&apos;t found — showing students from your account.
            <button
              type="button"
              className="ml-1 font-semibold text-primary underline"
              onClick={() => onNavigate(instructorSwimmersPath())}
            >
              Clear filter
            </button>
          </p>
        ) : null}
      </section>

      <div className="px-margin-screen">
        <InstructorSwimmersToolbar
          search={search}
          onSearchChange={setSearch}
        />
      </div>

      {error ? (
        <div className="space-y-2 px-margin-screen pt-3">
          <p role="alert" className="text-body-md text-error">{error}</p>
          <Button variant="secondary" onClick={() => void refresh()}>Retry students</Button>
        </div>
      ) : null}

      <section className="flex flex-col gap-3 px-margin-screen pt-stack-tight">
        {loading ? (
          <SkeletonCards label="Loading students" layout="student" gridClassName="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4" />
        ) : error ? null : swimmers.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-outline-variant/50 bg-surface-container-lowest p-8 text-center">
            <MaterialIcon name="groups" size={32} className="mx-auto mb-3 text-primary" />
            <p className="text-body-md text-on-surface-variant">
              {filteredCourse
                ? 'No students in this course yet. Share your course code so parents can enroll.'
                : 'No students yet. Share a course code so parents can enroll.'}
            </p>
            <Button className="mt-4" onClick={() => onNavigate(INSTRUCTOR_COURSES_PATH)}>Open Courses</Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center py-12 text-center">
            <MaterialIcon name="search_off" size={32} className="mb-3 text-primary" />
            <h4 className="text-headline-sm text-on-surface">No students found</h4>
            <p className="mt-1 max-w-xs text-body-sm text-on-surface-variant">
              Clear your search to see all {swimmers.length} students.
            </p>
            <Button type="button" variant="secondary" className="mt-4 rounded-full" onClick={() => setSearch('')}>
              Clear search
            </Button>
          </div>
        ) : (
          <ul className="grid grid-cols-1 items-stretch gap-3 md:grid-cols-2 md:gap-4">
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
              </li>
            ))}
          </ul>
        )}
      </section>
    </InstructorShell>
  )
}
