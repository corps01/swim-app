import {
  ageFromDateOfBirth,
  formatDateOfBirth,
  type SwimmerRosterEntry,
} from '../../lib/swimmers'
import { MaterialIcon, ProfileAvatar, StatusBadge, type StatusTone } from '../ui'

interface ParentHomeSwimmerCardProps {
  swimmer: SwimmerRosterEntry
  onOpenSwimmer: () => void
}

export function ParentHomeSwimmerCard({ swimmer, onOpenSwimmer }: ParentHomeSwimmerCardProps) {
  const age = ageFromDateOfBirth(swimmer.dateOfBirth)
  const born = formatDateOfBirth(swimmer.dateOfBirth)
  const fullName = `${swimmer.firstName} ${swimmer.lastName}`.trim()
  const linked = swimmer.enrollments.filter((row) => row.courseId && (row.status === 'active' || row.status === 'pending'))
  const enrolled = linked.some((row) => row.status === 'active')
  const status: { tone: StatusTone; label: string } = enrolled
    ? { tone: 'positive', label: 'Enrolled' }
    : linked.length > 0
      ? { tone: 'attention', label: 'Pending' }
      : { tone: 'neutral', label: 'Not enrolled' }

  return (
    <button
      type="button"
      id={`swimmer-${swimmer.id}`}
      aria-label={`View ${fullName}'s details`}
      onClick={onOpenSwimmer}
      className="interactive-card group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-outline-variant/30 bg-white text-left shadow-sm"
    >
      <span className="flex w-full items-center gap-3 border-b border-outline-variant/20 px-4 py-3.5">
        <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} avatarUrl={swimmer.avatarUrl} />
        <span className="min-w-0 flex-1 break-words text-headline-sm text-on-surface">{fullName}</span>
        <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-sky-800" />
      </span>
      <span className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3">
        <span className="text-body-sm text-on-surface-variant">
          {age != null ? `${age} years old` : 'Age not set'}
          {born ? ` · Born ${born}` : ''}
        </span>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </span>
    </button>
  )
}
