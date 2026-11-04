import { parentEnrollmentTimeLabel } from '../../lib/classSchedule'
import {
  ageFromDateOfBirth,
  formatDateOfBirth,
  type SwimmerClassEnrollment,
  type SwimmerRosterEntry,
} from '../../lib/swimmers'
import { MaterialIcon, ProfileAvatar, StatusBadge, type StatusTone } from '../ui'

interface ParentHomeSwimmerCardProps {
  swimmer: SwimmerRosterEntry
  onEnroll?: (childId: string) => void
  onOpenClass?: (classId: string) => void
  onViewActivity?: () => void
}

function ClassRow({ enrollment, onOpen }: { enrollment: SwimmerClassEnrollment; onOpen?: () => void }) {
  const meta = [enrollment.location?.trim(), enrollment.instructorName?.trim() && `Coach ${enrollment.instructorName.trim()}`]
    .filter(Boolean)
    .join(' · ')
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold text-cyan-800">{enrollment.className ?? 'Class'}</span>
          {enrollment.status === 'pending' ? <StatusBadge tone="attention">Pending</StatusBadge> : null}
        </span>
        <span className="block truncate text-sm text-slate-700">{parentEnrollmentTimeLabel(enrollment)}</span>
        {meta ? <span className="block truncate text-xs text-slate-500">{meta}</span> : null}
      </span>
      {onOpen ? <MaterialIcon name="chevron_right" size={20} className="shrink-0 text-slate-400" /> : null}
    </>
  )

  if (!onOpen) {
    return <div className="flex items-center gap-3 rounded-lg bg-slate-50 px-4 py-3">{content}</div>
  }
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-lg bg-slate-50 px-4 py-3 text-left hover:bg-slate-100"
    >
      {content}
    </button>
  )
}

export function ParentHomeSwimmerCard({ swimmer, onEnroll, onOpenClass, onViewActivity }: ParentHomeSwimmerCardProps) {
  const age = ageFromDateOfBirth(swimmer.dateOfBirth)
  const born = formatDateOfBirth(swimmer.dateOfBirth)
  const fullName = `${swimmer.firstName} ${swimmer.lastName}`.trim()
  const linked = swimmer.enrollments.filter((row) => row.classId && (row.status === 'active' || row.status === 'pending'))
  const enrolled = linked.some((row) => row.status === 'active')
  const status: { tone: StatusTone; label: string } = enrolled
    ? { tone: 'positive', label: 'Enrolled' }
    : linked.length > 0
      ? { tone: 'attention', label: 'Pending' }
      : { tone: 'neutral', label: 'Not enrolled' }

  return (
    <article
      id={`swimmer-${swimmer.id}`}
      aria-label={fullName}
      className="flex h-full flex-col rounded-2xl border border-slate-100 bg-white shadow-sm"
    >
      <div className="flex items-start justify-between gap-3 p-5 pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} />
          <div className="min-w-0">
            <h3 className="truncate text-lg font-bold text-slate-900">{fullName}</h3>
            <p className="truncate text-sm text-slate-600">
              {age != null ? `${age} years old` : 'Age not set'}
              {born ? ` · Born ${born}` : ''}
            </p>
          </div>
        </div>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </div>

      <div className="flex flex-1 flex-col gap-2 px-5 pb-5">
        {linked.length > 0 ? (
          <>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {linked.length === 1 ? 'Class' : `Classes · ${linked.length}`}
            </p>
            {linked.map((enrollment, index) => (
              <ClassRow
                key={`${enrollment.classId}-${index}`}
                enrollment={enrollment}
                onOpen={enrollment.classId && onOpenClass ? () => onOpenClass(enrollment.classId!) : undefined}
              />
            ))}
          </>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-3">
            <p className="text-sm text-slate-600">Not in a class yet.</p>
            {onEnroll ? (
              <button
                type="button"
                onClick={() => onEnroll(swimmer.id)}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-cyan-800 hover:bg-slate-50"
              >
                <MaterialIcon name="add" size={16} />
                Join a class
              </button>
            ) : null}
          </div>
        )}
      </div>

      {onViewActivity ? (
        <button
          type="button"
          onClick={onViewActivity}
          className="flex items-center justify-between gap-2 rounded-b-2xl border-t border-slate-100 px-5 py-3.5 text-left text-sm font-semibold text-cyan-800 hover:bg-slate-50"
        >
          Progress, health notes & forms
          <MaterialIcon name="arrow_forward" size={18} />
        </button>
      ) : null}
    </article>
  )
}
