import { wavePhaseFor } from '../graphics/DriftWaves'
import { ClassOverviewCard } from '../home/ClassOverviewCard'
import { accentForClass } from '../../lib/classAccent'
import { formatSeasonRangeLabel } from '../../lib/classSchedule'
import type { SwimClass } from '../../types/class'

interface InstructorClassCardProps {
  classRow: SwimClass
  swimmerCount: number
  hasScheduleRules?: boolean
  seasonStart?: string | null
  seasonEnd?: string | null
  listIndex?: number
  onOpenDetails: () => void
}

export function InstructorClassCard({
  classRow,
  swimmerCount,
  hasScheduleRules = true,
  seasonStart = null,
  seasonEnd = null,
  listIndex = 0,
  onOpenDetails,
}: InstructorClassCardProps) {
  return (
    <ClassOverviewCard
      accent={accentForClass(classRow.id, listIndex)}
      title={classRow.name}
      schedule={classRow.schedule_details?.trim() || 'Schedule not set'}
      scheduleNote={hasScheduleRules ? undefined : 'Not on Today until weekly times are added.'}
      location={classRow.location?.trim() || 'Location not set'}
      season={formatSeasonRangeLabel(seasonStart, seasonEnd)}
      wavePhase={wavePhaseFor(classRow.id, listIndex)}
      swimmerCount={swimmerCount}
      onOpen={onOpenDetails}
    />
  )
}
