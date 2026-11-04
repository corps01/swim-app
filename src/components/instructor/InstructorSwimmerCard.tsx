import type { InstructorSwimmerEntry } from '../../lib/api/instructorSwimmers'
import { MaterialIcon, ProfileAvatar } from '../ui'

export type SwimmerFormStatus = 'completed' | 'missing' | 'issues'

interface InstructorSwimmerCardProps {
  entry: InstructorSwimmerEntry
  onOpen: () => void
}

export function swimmerFormDisplayStatus(status: InstructorSwimmerEntry['status']): SwimmerFormStatus {
  if (status === 'active') return 'completed'
  return 'missing'
}

export function InstructorSwimmerCard({ entry, onOpen }: InstructorSwimmerCardProps) {
  const fullName = `${entry.firstName} ${entry.lastName}`

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full flex-col overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface-container-lowest text-left shadow-[0_12px_28px_-16px_rgba(15,23,42,0.18)] active:scale-[0.99]"
      data-name={fullName.toLowerCase()}
    >
      <div className="flex items-start justify-between gap-3 border-b border-outline-variant/20 px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <ProfileAvatar firstName={entry.firstName} lastName={entry.lastName} />
          <h3 className="truncate text-headline-sm text-on-surface group-hover:text-primary">{fullName}</h3>
        </div>
        <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-outline" />
      </div>

      <div className="flex flex-col gap-1 px-4 py-3 text-body-sm text-on-surface-variant">
        <p className="flex items-center gap-1">
          <MaterialIcon name="family_restroom" size={15} />
          Parent: <span className="font-medium text-on-surface">{entry.parentName}</span>
        </p>
        <p className="flex min-w-0 items-center gap-1.5">
          <MaterialIcon name="schedule" size={14} className="text-primary" />
          <span>Upcoming session</span>
          <span className="truncate font-semibold text-primary">{entry.classLabel}</span>
        </p>
      </div>
    </button>
  )
}
