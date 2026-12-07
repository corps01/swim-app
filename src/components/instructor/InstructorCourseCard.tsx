import { wavePhaseFor } from '../graphics/DriftWaves'
import { CourseOverviewCard } from '../home/CourseOverviewCard'
import { accentForCourse } from '../../lib/courseAccent'
import { formatSeasonRangeLabel } from '../../lib/courseSchedule'
import type { SwimCourse } from '../../types/course'

interface InstructorCourseCardProps {
  courseRow: SwimCourse
  swimmerCount: number
  hasScheduleRules?: boolean
  seasonStart?: string | null
  seasonEnd?: string | null
  listIndex?: number
  onOpenDetails: () => void
  onEditCourse: () => void
}

export function InstructorCourseCard({
  courseRow,
  swimmerCount,
  hasScheduleRules = true,
  seasonStart = null,
  seasonEnd = null,
  listIndex = 0,
  onOpenDetails,
  onEditCourse,
}: InstructorCourseCardProps) {
  return (
    <CourseOverviewCard
      accent={accentForCourse(courseRow.id, listIndex)}
      title={courseRow.name}
      schedule={courseRow.schedule_details?.trim() || 'Schedule not set'}
      scheduleNote={hasScheduleRules ? undefined : 'Not on Today until weekly times are added.'}
      location={courseRow.location?.trim() || 'Location not set'}
      season={formatSeasonRangeLabel(seasonStart, seasonEnd)}
      wavePhase={wavePhaseFor(courseRow.id, listIndex)}
      swimmerCount={swimmerCount}
      onOpen={onOpenDetails}
      onEdit={onEditCourse}
    />
  )
}
