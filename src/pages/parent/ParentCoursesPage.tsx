import { parentErrorMessage } from '../../lib/errors'
import { SkeletonCards } from '../../components/ui/LoadingSkeleton'
import { useMemo } from 'react'
import { wavePhaseFor } from '../../components/graphics/DriftWaves'
import { CourseOverviewCard } from '../../components/home/CourseOverviewCard'
import { ParentShell } from '../../components/navigation/ParentShell'
import { useAuth } from '../../hooks/useAuth'
import { useParentSwimmers } from '../../hooks/useParentSwimmers'
import { PARENT_COURSES_PATH, PARENT_BOOKINGS_PATH, PARENT_WAITLIST_PATH, parentEnrollPath, parentSwimmerCoursePath } from '../../lib/appNavigation'
import { accentForCourse } from '../../lib/courseAccent'
import { formatSeasonRangeLabel, parentEnrollmentTimeLabel } from '../../lib/courseSchedule'
import type { SwimmerCourseEnrollment, SwimmerRosterEntry } from '../../lib/swimmers'
import { Button, Card, MaterialIcon } from '../../components/ui'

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
  const { swimmers, loading, error } = useParentSwimmers(user?.id)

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
      <div className="flex flex-col gap-stack-loose pb-8 pt-2">
        <section>
          <p className="text-body-sm text-on-surface-variant">
            Every course your students are in.
          </p>
          <div className="mt-3 flex flex-wrap gap-2"><button type="button" className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-sky-800" onClick={()=>onNavigate(PARENT_BOOKINGS_PATH)}>My bookings</button><button type="button" className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-sky-800" onClick={()=>onNavigate(PARENT_WAITLIST_PATH)}>My waitlists</button></div>
        </section>

        <div><Button className="bg-primary! text-on-primary! hover:bg-primary-hover!" onClick={() => onNavigate(parentEnrollPath({ from: PARENT_COURSES_PATH }))}>Find a course</Button></div>

        {error ? (
          <p role="alert" className="rounded-2xl bg-error-container px-3 py-2 text-body-sm text-on-error-container">
            {parentErrorMessage(error)}
          </p>
        ) : null}

        {loading ? (
          <SkeletonCards label="Loading courses" layout="course" gridClassName="grid grid-cols-1 gap-stack-base lg:grid-cols-2" />
        ) : error ? null : courses.length === 0 ? (
          <Card variant="outline" className="items-center gap-2 rounded-3xl border-dashed py-8 text-center">
            <MaterialIcon name="menu_book" size={28} className="text-primary" />
            <p className="text-body-sm text-on-surface-variant">No courses yet. Use Find a course to browse or enter a code.</p>
          </Card>
        ) : (
          <ul className="grid grid-cols-1 gap-stack-base lg:grid-cols-2">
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
