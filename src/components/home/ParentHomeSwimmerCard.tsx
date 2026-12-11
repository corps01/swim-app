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
      className="interactive-card flex h-full w-full items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-5 text-left shadow-sm"
    >
      <span className="flex min-w-0 items-center gap-3">
        <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} avatarUrl={swimmer.avatarUrl} />
        <span className="min-w-0">
          <span className="block truncate text-lg font-bold text-slate-900">{fullName}</span>
          <span className="block truncate text-sm text-slate-600">
            {age != null ? `${age} years old` : 'Age not set'}
            {born ? ` · Born ${born}` : ''}
          </span>
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-2">
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
        <MaterialIcon name="chevron_right" size={20} className="text-sky-800" />
      </span>
    </button>
  )
}
