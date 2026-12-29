import type { InstructorSwimmerEntry } from '../../lib/api/instructorSwimmers'
import { MaterialIcon, ProfileAvatar } from '../ui'

interface InstructorSwimmerCardProps {
  entry: InstructorSwimmerEntry
  onOpen: () => void
}

export function InstructorSwimmerCard({ entry, onOpen }: InstructorSwimmerCardProps) {
  const fullName = `${entry.firstName} ${entry.lastName}`

  return (
    <button
      type="button"
      onClick={onOpen}
      className="interactive-card group flex w-full items-center gap-3 rounded-lg text-left"
      data-name={fullName.toLowerCase()}
    >
      <ProfileAvatar firstName={entry.firstName} lastName={entry.lastName} avatarUrl={entry.avatarUrl} />
      <div className="min-w-0 flex-1">
        <h3 className="truncate text-title-lg text-on-surface">{fullName}</h3>
        <p className="truncate text-body-sm text-on-surface-variant">{entry.courseLabel}</p>
        <p className="truncate text-body-sm text-on-surface-variant"><span className="sr-only">Parent: </span>{entry.parentName}</p>
      </div>
      <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-outline" />
    </button>
  )
}
