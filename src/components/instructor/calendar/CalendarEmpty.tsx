import { useAppPath } from '../../../hooks/useAppPath'
import { INSTRUCTOR_COURSES_PATH } from '../../../lib/appNavigation'
import { EmptyState } from '../../ui'
import { ActionButton } from '../../ui/ActionButton'

export function CalendarEmpty({ week = false }: { week?: boolean }) {
  const { navigate } = useAppPath()
  return <EmptyState icon="event_busy" className={week ? 'hidden md:block' : undefined}
    title={week ? 'No matching Sessions this week' : 'No matching Sessions on this day'}
    description="Try another date, adjust your filters or edit the schedule in Courses."
    action={<ActionButton onClick={() => navigate(INSTRUCTOR_COURSES_PATH)}>Open Courses</ActionButton>} />
}
