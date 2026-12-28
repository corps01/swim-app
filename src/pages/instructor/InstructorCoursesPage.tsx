import { useEffect, useMemo, useState } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { InstructorCourseCard } from '../../components/instructor/InstructorCourseCard'
import { useAuth } from '../../hooks/useAuth'
import { useInstructorCourses } from '../../hooks/useInstructorCourses'
import { useInstructorSwimmers } from '../../hooks/useInstructorSwimmers'
import type { InstructorSwimmerEntry } from '../../lib/api/instructorSwimmers'
import { fetchCourseSeasonRanges, type CourseSeasonRange } from '../../lib/api/courseSchedule'
import { INSTRUCTOR_OPENINGS_PATH, instructorCourseDetailPath } from '../../lib/appNavigation'
import { SkeletonCards, SkeletonLine } from '../../components/ui/LoadingSkeleton'
import { AlertMessage, MaterialIcon } from '../../components/ui'
import { ActionButton as Button } from '../../components/ui/ActionButton'


interface InstructorCoursesPageProps {
  onNavigate: (path: string) => void
  onNewCourse: () => void
}

export function InstructorCoursesPage({ onNavigate, onNewCourse }: InstructorCoursesPageProps) {
  const { user } = useAuth()
  const instructorId = user?.id
  const instructorName = user?.fullName ?? 'Instructor'
  const { courses, loading: coursesLoading, error: coursesError, refresh: refreshCourses } = useInstructorCourses(instructorId)
  const { swimmers: allSwimmers, loading: swimmersLoading, error: swimmersError, refresh: refreshSwimmers } = useInstructorSwimmers()
  const gridClassName = 'grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4'
  const [seasonByCourseId, setSeasonByCourseId] = useState<Map<string, CourseSeasonRange>>(new Map())

  useEffect(() => {
    if (courses.length === 0) return
    let cancelled = false
    void fetchCourseSeasonRanges(courses.map((row) => row.id))
      .then((ranges) => {
        if (!cancelled) setSeasonByCourseId(ranges)
      })
      .catch(() => {
        if (!cancelled) setSeasonByCourseId(new Map())
      })
    return () => {
      cancelled = true
    }
  }, [courses])

  const swimmersByCourse = useMemo(() => {
    const map = new Map<string, InstructorSwimmerEntry[]>()
    for (const courseRow of courses) {
      map.set(courseRow.id, [])
    }
    for (const entry of allSwimmers) {
      if (entry.courseId) {
        const roster = map.get(entry.courseId)
        if (roster) roster.push(entry)
      }
    }
    return map
  }, [allSwimmers, courses])

  return (
    <InstructorShell
      activeTab="courses"
      onNavigate={onNavigate}
      instructorName={instructorName || 'Instructor'}
      wideContent
    >
      <section className="flex flex-col gap-3 px-margin-screen pb-stack-tight pt-stack-base sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-body-md text-on-surface-variant">
            {coursesLoading
              ? <SkeletonLine label="Loading…" />
              : courses.length === 0
                ? 'Add a course to get a code for parents'
                : 'Open a course to manage its roster and invite parents'}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
        <Button variant="secondary" className="whitespace-nowrap px-2 sm:px-4" onClick={() => onNavigate(INSTRUCTOR_OPENINGS_PATH)}>Instructor waitlist</Button>
        <Button type="button" className="whitespace-nowrap px-2 sm:px-4" onClick={onNewCourse}>
          <MaterialIcon name="add" size={18} />
          Create course
        </Button>
        </div>
      </section>

      {coursesError ? <div className="space-y-2 px-margin-screen pb-2"><AlertMessage>{coursesError}</AlertMessage><Button variant="secondary" onClick={() => void refreshCourses()}>Retry Courses</Button></div> : null}
      {!coursesLoading && !coursesError && courses.length > 0 && swimmersError ? <div className="space-y-2 px-margin-screen pb-2"><AlertMessage>{swimmersError}</AlertMessage><Button variant="secondary" onClick={() => void refreshSwimmers()}>Retry student counts</Button></div> : null}

      <section className={`${gridClassName} px-margin-screen`}>
        {coursesLoading ? (
          <SkeletonCards label="Loading courses" layout="course" className="col-span-full" gridClassName={gridClassName} />
        ) : coursesError ? null : courses.length === 0 ? (
          <div className="col-span-full rounded-3xl border border-dashed border-outline-variant/50 bg-surface-container-lowest p-8 text-center">
            <div className="mx-auto mb-3 flex size-16 items-center justify-center rounded-full bg-surface-container text-primary">
              <MaterialIcon name="menu_book" size={32} />
            </div>
            <p className="text-body-md text-on-surface-variant">
              No courses yet. Create a course to generate an invite code for parents.
            </p>

          </div>
        ) : (
          courses.map((courseRow, index) => {
            const roster = swimmersByCourse.get(courseRow.id) ?? []
            return <InstructorCourseCard
              key={courseRow.id}
              courseRow={courseRow}
              listIndex={index}
              swimmerCount={roster.length}
              rosterStatus={swimmersLoading ? 'loading' : swimmersError ? 'unavailable' : undefined}
              rosterPreview={roster.length < 5 ? roster.map((entry) => ({
                id: entry.childId,
                name: `${entry.firstName} ${entry.lastName}`.trim(),
                shortName: entry.lastName ? `${entry.firstName} ${entry.lastName.charAt(0)}.` : entry.firstName,
              })) : []}
              hasScheduleRules={seasonByCourseId.has(courseRow.id)}
              seasonStart={seasonByCourseId.get(courseRow.id)?.seasonStart ?? null}
              seasonEnd={seasonByCourseId.get(courseRow.id)?.seasonEnd ?? null}
              onOpenDetails={() => onNavigate(instructorCourseDetailPath(courseRow.id, { from: 'courses' }))}
            />
          })
        )}
      </section>
    </InstructorShell>
  )
}
