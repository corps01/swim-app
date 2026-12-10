import { useEffect, useMemo, useState } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { InstructorCourseCard } from '../../components/instructor/InstructorCourseCard'
import { useAuth } from '../../hooks/useAuth'
import { useInstructorCourses } from '../../hooks/useInstructorCourses'
import { useInstructorSwimmers } from '../../hooks/useInstructorSwimmers'
import { fetchCourseSeasonRanges, type CourseSeasonRange } from '../../lib/api/courseSchedule'
import { instructorCourseDetailPath, instructorEditCoursePath } from '../../lib/appNavigation'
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
  const error = coursesError || swimmersError
  const retry = () => { void refreshCourses(); void refreshSwimmers() }
  const [seasonByCourseId, setSeasonByCourseId] = useState<Map<string, CourseSeasonRange>>(new Map())

  useEffect(() => {
    if (courses.length === 0) {
      setSeasonByCourseId(new Map())
      return
    }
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

  const swimmerCountByCourse = useMemo(() => {
    const map = new Map<string, number>()
    for (const courseRow of courses) {
      map.set(courseRow.id, 0)
    }
    for (const entry of allSwimmers) {
      if (entry.courseId) {
        map.set(entry.courseId, (map.get(entry.courseId) ?? 0) + 1)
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
              ? 'Loading…'
              : courses.length === 0
                ? 'Add a course to get a code for parents'
                : 'Open a course to manage its roster and invite parents'}
          </p>
        </div>
        <Button type="button" className="w-full shrink-0 sm:w-auto" onClick={onNewCourse}>
          <MaterialIcon name="add" size={18} />
          Create course
        </Button>
      </section>

      {error ? <div className="space-y-2 px-margin-screen pb-2"><AlertMessage>{error}</AlertMessage><Button variant="secondary" onClick={retry}>Retry Courses</Button></div> : null}

      <section className="grid grid-cols-1 gap-3 px-margin-screen md:grid-cols-2 md:gap-4">
        {coursesLoading || swimmersLoading ? (
          <p className="col-span-full text-body-md text-on-surface-variant">Loading courses…</p>
        ) : error ? null : courses.length === 0 ? (
          <div className="col-span-full rounded-3xl border border-dashed border-outline-variant/50 bg-surface-container-lowest p-8 text-center">
            <div className="mx-auto mb-3 flex size-16 items-center justify-center rounded-full bg-surface-container text-primary">
              <MaterialIcon name="menu_book" size={32} />
            </div>
            <p className="text-body-md text-on-surface-variant">
              No courses yet. Create a course to generate an invite code for parents.
            </p>

          </div>
        ) : (
          courses.map((courseRow, index) => (
            <InstructorCourseCard
              key={courseRow.id}
              courseRow={courseRow}
              listIndex={index}
              swimmerCount={swimmerCountByCourse.get(courseRow.id) ?? 0}
              hasScheduleRules={seasonByCourseId.has(courseRow.id)}
              seasonStart={seasonByCourseId.get(courseRow.id)?.seasonStart ?? null}
              seasonEnd={seasonByCourseId.get(courseRow.id)?.seasonEnd ?? null}
              onOpenDetails={() => onNavigate(instructorCourseDetailPath(courseRow.id, { from: 'courses' }))}
              onEditCourse={() => onNavigate(instructorEditCoursePath(courseRow.id, { from: 'courses' }))}
            />
          ))
        )}
      </section>
    </InstructorShell>
  )
}
