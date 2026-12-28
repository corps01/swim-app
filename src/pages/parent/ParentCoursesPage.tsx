import { parentErrorMessage } from '../../lib/errors'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useMemo } from 'react'
import { wavePhaseFor } from '../../components/graphics/wavePhaseFor'
import { CourseOverviewCard } from '../../components/home/CourseOverviewCard'
import { ParentShell } from '../../components/navigation/ParentShell'
import { useAuth } from '../../hooks/useAuth'
import { useParentSwimmers } from '../../hooks/useParentSwimmers'
import { PARENT_COURSES_PATH, PARENT_BOOKINGS_PATH, PARENT_WAITLIST_PATH, parentEnrollPath, parentSwimmerCoursePath } from '../../lib/appNavigation'
import { accentForCourse } from '../../lib/courseAccent'
import { formatSeasonRangeLabel, parentEnrollmentTimeLabel } from '../../lib/courseSchedule'
import type { SwimmerCourseEnrollment, SwimmerRosterEntry } from '../../lib/swimmers'
import { ActionButton as Button } from '../../components/ui/ActionButton'
import { Card, MaterialIcon } from '../../components/ui'
import { OpenBookingCards } from '../../components/parent/OpenBookingCards'

interface ParentCoursesPageProps {
  onNavigate: (path: string) => void
}

interface CourseGroup {
  courseId: string
  enrollment: SwimmerCourseEnrollment
  swimmers: SwimmerRosterEntry[]
}

export function ParentCoursesPage({ onNavigate }: ParentCoursesPageProps) {
  const { user } = useAuth()
  const { swimmers, loading, error, refresh } = useParentSwimmers(user?.id)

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
      <div className="flex flex-col gap-3 pb-8 pt-stack-base">
        <section className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" className="flex-1 sm:flex-none" onClick={() => onNavigate(PARENT_BOOKINGS_PATH)}>My bookings</Button>
          <Button variant="secondary" className="flex-1 sm:flex-none" onClick={() => onNavigate(PARENT_WAITLIST_PATH)}>My waitlists</Button>
          <Button className="w-full sm:ml-auto sm:w-auto" leadingIcon={<MaterialIcon name="search" size={18} />}
            onClick={() => onNavigate(parentEnrollPath({ from: PARENT_COURSES_PATH }))}>
            Find a course
          </Button>
        </section>

        {user?.id && !loading ? <OpenBookingCards parentId={user.id} version={swimmers} onNavigate={onNavigate} /> : null}

        {error ? (
          <p role="alert" className="rounded-2xl bg-error-container px-3 py-2 text-body-sm text-on-error-container">
            {parentErrorMessage(error)}{' '}
            <button type="button" className="min-h-11 font-semibold underline" onClick={() => void refresh()}>Try again</button>
          </p>
        ) : null}

        {loading ? (
          <SkeletonCards label="Loading courses" layout="course" gridClassName="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4" />
        ) : error ? null : courses.length === 0 ? (
          <Card variant="outline" className="items-center gap-2 rounded-2xl border-dashed py-8 text-center">
            <MaterialIcon name="menu_book" size={28} className="text-primary" />
            <p className="text-body-sm text-on-surface-variant">No courses yet. Use Find a course to browse or enter a code.</p>
          </Card>
        ) : (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
            {courses.map(({ courseId, enrollment, swimmers: kids }, index) => {
              const swimmerRows = kids.map((swimmer) => {
                return {
                  id: swimmer.id,
                  name: `${swimmer.firstName} ${swimmer.lastName}`.trim(),
                }
              })
              const soloEnrollment =
                kids.length === 1
                  ? (kids[0].enrollments.find((row) => row.courseId === courseId) ?? enrollment)
                  : null

              return (
              <li key={courseId}>
                <CourseOverviewCard
                  accent={accentForCourse(courseId, index)}
                  title={enrollment.courseName ?? 'Course'}
                  courseType={enrollment.courseTypeName}
                  status={enrollment.status === 'pending' ? 'pending' : 'active'}
                  activeLabel="Enrolled"
                  instructor={enrollment.instructorName?.trim() || 'Instructor not set'}
                  schedule={
                    soloEnrollment ? parentEnrollmentTimeLabel(soloEnrollment) : undefined
                  }
                  scheduleLabel="Session time"
                  location={enrollment.location?.trim() || 'Location not set'}
                  season={formatSeasonRangeLabel(enrollment.seasonStart, enrollment.seasonEnd)}
                  wavePhase={wavePhaseFor(courseId, index)}
                  onOpen={() => onNavigate(parentSwimmerCoursePath(kids[0].id, courseId))}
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
