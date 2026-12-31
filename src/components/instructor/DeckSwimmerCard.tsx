import { ActionButton } from '../ui/ActionButton'
import { ActionLink } from '../ui/ActionLink'
import type { SessionDeckSwimmer } from '../../lib/api/sessionDeck'
import type { DeckFitness } from '../../lib/api/budsClearance'
import type { AttendanceMark } from '../../lib/sessionAttendance'
import { getDeckClearanceState, type DeckClearanceStatus } from '../../utils/healthClearance'
import { assignedSlotLabel, formatSlotAssignmentsCondensed } from '../../lib/courseSchedule'
import { MaterialIcon, ProfileAvatar, StatusBadge, type StatusTone } from '../ui'
import { cn } from '../../lib/cn'
import { dialNumber } from '../../lib/phone'

interface DeckSwimmerCardProps {
  swimmer: SessionDeckSwimmer
  savingAttendance: boolean
  mark: AttendanceMark
  formPending: boolean
  checksAvailable: boolean
  fitness?: DeckFitness | null
  /** The Session is over. */
  past?: boolean
  /** Day of a later Session. Attendance cannot be marked before it. */
  opensOn?: string
  onOpenSwimmer?: () => void
  onOpenSignedForm?: () => void
  onMarkAttendance: (mark: AttendanceMark) => void
  onLogProgress: () => void
}

const STATUS_STYLES: Record<DeckClearanceStatus, { tone: StatusTone; text: string }> = {
  UNKNOWN: { tone: 'neutral', text: 'text-slate-600' },
  CLEARED: { tone: 'positive', text: 'text-emerald-700' },
  BARRED: { tone: 'danger', text: 'text-red-700' },
  FORM_PENDING: { tone: 'attention', text: 'text-amber-800' },
  CAUTION: { tone: 'attention', text: 'text-amber-800' },
}

export function DeckSwimmerCard({
  swimmer,
  mark,
  formPending,
  checksAvailable,
  fitness,
  past,
  opensOn,
  onOpenSwimmer,
  onOpenSignedForm,
  savingAttendance,
  onMarkAttendance,
  onLogProgress,
}: DeckSwimmerCardProps) {
  const clearance = getDeckClearanceState({ formPending, checksAvailable, past }, fitness)
  const status = STATUS_STYLES[clearance.status]
  const fullName = `${swimmer.firstName} ${swimmer.lastName}`.trim()
  const phone = dialNumber(swimmer.parentPhone)
  const hasNotes = swimmer.notes.trim().length > 0
  const slotLabel =
    assignedSlotLabel(swimmer.slotStartTime, swimmer.slotIntervalMinutes) ??
    formatSlotAssignmentsCondensed(swimmer.slotAssignments, swimmer.slotIntervalMinutes)
  const meta = [slotLabel, `Parent: ${swimmer.parentName}`, phone ? null : 'No phone on file'].filter(Boolean).join(' · ')

  return (
    <article
      aria-label={`${fullName}, ${clearance.label}`}
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} size="md" />
          <div className="min-w-0">
            {onOpenSwimmer ? (
              <button
                type="button"
                onClick={onOpenSwimmer}
                className="block max-w-full truncate text-left text-lg font-bold text-slate-900 hover:text-sky-700"
              >
                {fullName}
              </button>
            ) : (
              <h3 className="truncate text-lg font-bold text-slate-900">{fullName}</h3>
            )}
            <p className="break-words text-sm text-slate-600">{meta}</p>
          </div>
        </div>
        <StatusBadge tone={status.tone}>{clearance.label}</StatusBadge>
      </div>

      <p className={cn('flex items-start gap-1.5 text-sm', status.text)}>
        <MaterialIcon name={clearance.icon} size={18} className="mt-px shrink-0" />
        {clearance.detail}
      </p>

      {hasNotes ? (
        <section aria-label={`Health notes for ${fullName}`} className="rounded-xl bg-slate-100 px-4 py-3">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <MaterialIcon name="health_and_safety" size={18} className="text-amber-700" />
            Health notes
          </h3>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">{swimmer.notes}</p>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <ActionButton onClick={onLogProgress} className="w-full sm:w-auto"
          leadingIcon={<MaterialIcon name="photo_camera" size={20} />}>Log progress</ActionButton>
        {onOpenSignedForm && <ActionButton variant="secondary" onClick={onOpenSignedForm}
          leadingIcon={<MaterialIcon name="picture_as_pdf" size={16} />}>Signed form</ActionButton>}
        {phone && <ActionLink href={`tel:${phone}`}><MaterialIcon name="call" size={16} />Call parent</ActionLink>}
      </div>

      {mark !== 'unmarked' && <ActionButton variant="ghost" size="sm" disabled={savingAttendance}
        className="self-start" aria-label={`Clear attendance for ${fullName}`}
        onClick={() => onMarkAttendance('unmarked')}>Clear attendance</ActionButton>}
      {opensOn && <p className="text-sm text-slate-600">Attendance opens on {opensOn}.</p>}
      <div role="group" aria-label={`Attendance for ${fullName}`} className="grid grid-cols-2 gap-2">
        {(
          [
            { value: 'present', label: 'Present', icon: 'check', selectedClass: 'border-emerald-700 bg-emerald-700 text-white', iconClass: 'text-emerald-700' },
            { value: 'absent', label: 'Absent', icon: 'close', selectedClass: 'border-red-600 bg-red-600 text-white', iconClass: 'text-red-600' },
          ] as const
        ).map((option) => {
          const selected = mark === option.value
          return (
            <button
              key={option.value}
              type="button"
              disabled={savingAttendance || Boolean(opensOn)}
              aria-pressed={selected}
              onClick={() => onMarkAttendance(option.value)}
              className={cn(
                'flex h-14 items-center justify-center gap-1.5 rounded-lg border text-base font-semibold transition-colors',
                selected ? option.selectedClass : 'border-slate-300 bg-white text-slate-900 enabled:hover:bg-slate-50',
                opensOn && 'cursor-not-allowed opacity-50',
              )}
            >
              <MaterialIcon name={selected ? 'check_circle' : option.icon} size={22} filled={selected} className={selected ? undefined : option.iconClass} />
              {selected && savingAttendance ? 'Saving…' : option.label}
            </button>
          )
        })}
      </div>
    </article>
  )
}
