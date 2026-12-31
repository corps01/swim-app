import { CourseOverviewCard, type CourseOverviewSwimmer } from '../home/CourseOverviewCard'
import { accentForCourse } from '../../lib/courseAccent'
import { courseTermStatus, formatSeasonRangeLabel, tidyScheduleDays } from '../../lib/courseSchedule'
import type { InstructorCourse } from '../../lib/api/courses'

interface InstructorCourseCardProps {
  courseRow: InstructorCourse
  swimmerCount: number
  rosterStatus?: 'loading' | 'unavailable'
  rosterPreview: CourseOverviewSwimmer[]
  hasScheduleRules?: boolean
  seasonStart?: string | null
  seasonEnd?: string | null
  listIndex?: number
  onOpenDetails: () => void
  onEdit: () => void
}

export function InstructorCourseCard({
  courseRow,
  swimmerCount,
  rosterStatus,
  rosterPreview,
  hasScheduleRules = true,
  seasonStart = null,
  seasonEnd = null,
  listIndex = 0,
  onOpenDetails,
  onEdit,
}: InstructorCourseCardProps) {
  return (
    <CourseOverviewCard
      accent={accentForCourse(courseRow.id, listIndex)}
      title={courseRow.name}
      activeLabel={courseRow.status === 'cancelled' ? 'Cancelled' : courseRow.status === 'completed' ? 'Completed' : courseRow.status === 'draft' ? 'Draft' : courseTermStatus(seasonStart, seasonEnd, courseRow.timezone)}
      courseType={courseRow.course_type_name}
      scheduleLabel="Schedule"
      schedule={tidyScheduleDays(courseRow.schedule_details) || 'Schedule not set'}
      scheduleNote={hasScheduleRules ? undefined : 'Not on Calendar until weekly times are added.'}
      location={courseRow.location?.trim() || 'Location not set'}
      season={formatSeasonRangeLabel(seasonStart, seasonEnd)}
      swimmerCount={swimmerCount}
      rosterStatus={rosterStatus}
      rosterPreview={rosterPreview}
      onOpen={onOpenDetails}
      onEdit={onEdit}
    />
  )
}
