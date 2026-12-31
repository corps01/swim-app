import { useStudentWords } from '../../contexts/useStudentWords'
import {
  ageFromDateOfBirth,
  formatDateOfBirth,
  type SwimmerRosterEntry,
} from '../../lib/swimmers'
import { ProfileAvatar, StatusBadge, type StatusTone } from '../ui'
import { ActionButton } from '../ui/ActionButton'
import { RecordContextMenu } from '../ui/RecordContextMenu'

interface ParentHomeSwimmerCardProps {
  swimmer: SwimmerRosterEntry
  /** A request for this student has no answer yet. */
  waiting?: boolean
  onOpenSwimmer: () => void
  onEditSwimmer: () => void
}

export function ParentHomeSwimmerCard({ swimmer, waiting, onOpenSwimmer, onEditSwimmer }: ParentHomeSwimmerCardProps) {
  const words = useStudentWords()
  const age = ageFromDateOfBirth(swimmer.dateOfBirth)
  const born = formatDateOfBirth(swimmer.dateOfBirth)
  const fullName = `${swimmer.firstName} ${swimmer.lastName}`.trim()
  const linked = swimmer.enrollments.filter((row) => row.courseId && (row.status === 'active' || row.status === 'pending'))
  const enrolled = linked.some((row) => row.status === 'active')
  const status: { tone: StatusTone; label: string } = enrolled
    ? { tone: 'positive', label: 'Enrolled' }
    : linked.length > 0
      ? { tone: 'attention', label: 'Pending' }
      : waiting ? { tone: 'attention', label: 'Request waiting' } : { tone: 'neutral', label: 'Not enrolled' }

  return (
    <RecordContextMenu label={fullName} actions={[
      { label: `View ${words.one}`, icon: 'person', onSelect: onOpenSwimmer },
      { label: 'Edit profile', icon: 'edit', onSelect: onEditSwimmer },
    ]}>
      {handlers => (
        <article id={`swimmer-${swimmer.id}`} className="flex min-w-0 items-center gap-2">
          <button type="button" {...handlers} aria-label={`View ${fullName}'s details`} onClick={onOpenSwimmer}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left hover:bg-surface-dim">
            <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} avatarUrl={swimmer.avatarUrl} />
            <span className="min-w-0 flex-1">
              <span className="block break-words text-headline-sm text-on-surface">{fullName}</span>
              <span className="block text-body-sm text-on-surface-variant">
                {age != null ? `${age} years old` : born ? `Born ${born}` : 'Age not set'}
              </span>
            </span>
            <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
          </button>
          <ActionButton variant="ghost" size="sm" aria-label={`Edit ${fullName}’s profile`} onClick={onEditSwimmer}>Edit</ActionButton>
        </article>
      )}
    </RecordContextMenu>
  )
}
