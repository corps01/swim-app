import { parentErrorMessage } from '../../lib/errors'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useMemo } from 'react'
import { CourseOverviewCard } from '../../components/home/CourseOverviewCard'
import { ParentShell } from '../../components/navigation/ParentShell'
import { useAuth } from '../../hooks/useAuth'
import { useParentSwimmers } from '../../hooks/useParentSwimmers'
import { PARENT_COURSES_PATH, PARENT_BOOKINGS_PATH, PARENT_WAITLIST_PATH, parentEnrollPath, parentSwimmerCoursePath } from '../../lib/appNavigation'
import { accentForCourse } from '../../lib/courseAccent'
import { formatSeasonRangeLabel, parentEnrollmentTimeLabel } from '../../lib/courseSchedule'
import type { ParentEnrollment, ParentSwimmer } from '../../lib/api/swimmers'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { EmptyState, MaterialIcon } from '../../components/ui'
import { OpenBookingCards } from '../../components/parent/OpenBookingCards'
import { useOpenRequests } from '../../components/parent/openRequests'

interface ParentCoursesPageProps {
  onNavigate: (path: string) => void
}

interface CourseGroup {
  courseId: string
  enrollment: ParentEnrollment
  swimmers: ParentSwimmer[]
}

export function ParentCoursesPage({ onNavigate }: ParentCoursesPageProps) {
  const { user } = useAuth()
  const { swimmers, loading, error, refresh } = useParentSwimmers(user?.id)
  const requests = useOpenRequests(user?.id, swimmers)
  const waitingForCourses = loading || (!error && user?.id != null && requests === undefined)

  const courses = useMemo(() => {
    const groups = new Map<string, CourseGroup>()
    for (const swimmer of swimmers) {
      for (const enrollment of swimmer.enrollments) {
        if (!enrollment.courseId || enrollment.status === 'inactive') continue
        const existing = groups.get(enrollment.courseId)
        if (existing) {
          if (!existing.swimmers.some((row) => row.id === swimmer.id)) existing.swimmers.push(swimmer)
          continue
        }
        groups.set(enrollment.courseId, { courseId: enrollment.courseId, enrollment, swimmers: [swimmer] })
      }
    }
    return [...groups.values()].sort((a, b) =>
      (a.enrollment.courseName ?? '').localeCompare(b.enrollment.courseName ?? ''),
    )
  }, [swimmers])

  return (
    <ParentShell activePath={PARENT_COURSES_PATH} onNavigate={onNavigate}>
      <div className="flex flex-col gap-4 pb-8 pt-5">
        <section className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" className="flex-1 whitespace-nowrap px-2 sm:flex-none sm:px-4" onClick={() => onNavigate(PARENT_BOOKINGS_PATH)}>My bookings</Button>
          <Button variant="secondary" className="flex-1 whitespace-nowrap px-2 sm:flex-none sm:px-4" onClick={() => onNavigate(PARENT_WAITLIST_PATH)}>My waitlists</Button>
          <Button className="w-full sm:ml-auto sm:w-auto" leadingIcon={<MaterialIcon name="search" size={18} />}
            onClick={() => onNavigate(parentEnrollPath({ from: PARENT_COURSES_PATH }))}>
            Find a course
          </Button>
        </section>

        {waitingForCourses ? null : <OpenBookingCards rows={requests} onNavigate={onNavigate} />}

        {error ? (
          <p role="alert" className="rounded-2xl bg-error-container px-3 py-2 text-body-sm text-on-error-container">
            {parentErrorMessage(error)}{' '}
            <button type="button" className="min-h-11 font-semibold underline" onClick={() => void refresh()}>Try again</button>
          </p>
        ) : null}

        {waitingForCourses ? (
          <SkeletonCards label="Loading courses" layout="course" gridClassName="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4" />
        ) : error || (!courses.length && requests?.length !== 0) ? null : courses.length === 0 ? (
          <EmptyState icon="menu_book" title="No courses yet" description="Use Find a course to browse courses or enter a code." />
        ) : (
          <ul className="stagger flat-grid grid grid-cols-1 gap-x-10 md:grid-cols-2">
            {courses.map(({ courseId, enrollment, swimmers: kids }, index) => {
              const swimmerRows = kids.map((swimmer) => {
                return {
                  id: swimmer.id,
                  pending: swimmer.enrollments.find(row => row.courseId === courseId && row.status !== 'inactive')?.status === 'pending',
                  onOpen: () => onNavigate(parentSwimmerCoursePath(swimmer.id, courseId, { from: PARENT_COURSES_PATH })),
                  name: `${swimmer.firstName} ${swimmer.lastName}`.trim(),
                }
              })
              const times = kids.map((kid) => {
                const own = kid.enrollments.find((row) => row.courseId === courseId && row.status !== 'inactive') ?? enrollment
                return { name: kid.firstName, time: parentEnrollmentTimeLabel(own) }
              })
              const sameTime = times.every((row) => row.time === times[0].time)

              return (
              <li key={courseId}>
                <CourseOverviewCard
                  accent={accentForCourse(courseId, index)}
                  title={enrollment.courseName ?? 'Course'}
                  courseType={enrollment.courseTypeName}
                  instructor={enrollment.instructorName?.trim() || 'Instructor not set'}
                  schedule={
                    sameTime ? times[0].time : times.map((row) => `${row.name}: ${row.time}`).join('\n')
                  }
                  scheduleLabel="Session time"
                  location={enrollment.location?.trim() || 'Location not set'}
                  season={formatSeasonRangeLabel(enrollment.seasonStart, enrollment.seasonEnd)}
                  swimmers={swimmerRows}
                />
              </li>
              )
            })}
          </ul>
        )}
      </div>
    </ParentShell>
  )
}
