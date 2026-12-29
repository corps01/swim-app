import {
  ageFromDateOfBirth,
  formatDateOfBirth,
  type SwimmerRosterEntry,
} from '../../lib/swimmers'
import { MaterialIcon, ProfileAvatar, StatusBadge, type StatusTone } from '../ui'
import { ActionButton } from '../ui/ActionButton'
import { RecordContextMenu } from '../ui/RecordContextMenu'

interface ParentHomeSwimmerCardProps {
  swimmer: SwimmerRosterEntry
  onOpenSwimmer: () => void
  onEditSwimmer: () => void
}

export function ParentHomeSwimmerCard({ swimmer, onOpenSwimmer, onEditSwimmer }: ParentHomeSwimmerCardProps) {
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
    <RecordContextMenu label={fullName} actions={[
      { label: 'View student', icon: 'person', onSelect: onOpenSwimmer },
      { label: 'Edit profile', icon: 'edit', onSelect: onEditSwimmer },
    ]}>
      {handlers => (
        <article id={`swimmer-${swimmer.id}`} className="flex h-full min-w-0 flex-col rounded-2xl border border-border bg-surface shadow-sm">
          <button type="button" {...handlers} aria-label={`View ${fullName}'s details`} onClick={onOpenSwimmer}
            className="flex w-full items-center gap-3 rounded-t-2xl px-4 py-3.5 text-left hover:bg-surface-dim">
            <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} avatarUrl={swimmer.avatarUrl} />
            <span className="min-w-0 flex-1">
              <span className="block break-words text-headline-sm text-on-surface">{fullName}</span>
              <span className="block text-body-sm text-on-surface-variant">
                {age != null ? `${age} years old` : born ? `Born ${born}` : 'Age not set'}
              </span>
            </span>
            <MaterialIcon name="chevron_right" size={20} className="text-action" />
          </button>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-1">
            <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
            <ActionButton variant="ghost" size="sm" aria-label={`Edit ${fullName}’s profile`} onClick={onEditSwimmer}>Edit profile</ActionButton>
          </div>
        </article>
      )}
    </RecordContextMenu>
  )
}
