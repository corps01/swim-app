import type { SessionDeckSwimmer } from '../../lib/api/sessionDeck'
import type { DeckFitness } from '../../lib/api/budsClearance'
import type { AttendanceMark } from '../../lib/sessionAttendance'
import { getDeckClearanceState, type DeckClearanceStatus } from '../../utils/healthClearance'
import { assignedSlotLabel, formatSlotAssignmentsCondensed } from '../../lib/courseSchedule'
import { MaterialIcon, ProfileAvatar, StatusBadge, type StatusTone } from '../ui'
import { cn } from '../../lib/cn'

interface DeckSwimmerCardProps {
  swimmer: SessionDeckSwimmer
  savingAttendance: boolean
  mark: AttendanceMark
  formPending: boolean
  checksAvailable: boolean
  fitness?: DeckFitness | null
  onOpenSwimmer?: () => void
  onOpenSignedForm?: () => void
  onMarkAttendance: (mark: AttendanceMark) => void
  onLogProgress: () => void
}

const STATUS_STYLES: Record<DeckClearanceStatus, { tone: StatusTone; rail: string; text: string }> = {
  UNKNOWN: { tone: 'neutral', rail: 'border-l-slate-300', text: 'text-slate-600' },
  CLEARED: { tone: 'positive', rail: 'border-l-emerald-600', text: 'text-emerald-700' },
  BARRED: { tone: 'danger', rail: 'border-l-red-500', text: 'text-red-700' },
  FORM_PENDING: { tone: 'attention', rail: 'border-l-amber-400', text: 'text-amber-800' },
  CAUTION: { tone: 'attention', rail: 'border-l-amber-400', text: 'text-amber-800' },
}

export function DeckSwimmerCard({
  swimmer,
  mark,
  formPending,
  checksAvailable,
  fitness,
  onOpenSwimmer,
  onOpenSignedForm,
  savingAttendance,
  onMarkAttendance,
  onLogProgress,
}: DeckSwimmerCardProps) {
  const clearance = getDeckClearanceState({ formPending, checksAvailable }, fitness)
  const status = STATUS_STYLES[clearance.status]
  const fullName = `${swimmer.firstName} ${swimmer.lastName}`.trim()
  const phone = swimmer.parentPhone?.replace(/\s/g, '') || null
  const hasNotes = swimmer.notes.trim().length > 0
  const slotLabel =
    assignedSlotLabel(swimmer.slotStartTime, swimmer.slotIntervalMinutes) ??
    formatSlotAssignmentsCondensed(swimmer.slotAssignments, swimmer.slotIntervalMinutes)
  const meta = [slotLabel, `Parent: ${swimmer.parentName}`, phone ? null : 'No phone on file'].filter(Boolean).join(' · ')

  return (
    <article
      aria-label={`${fullName}, ${clearance.label}`}
      className={cn(
        'flex flex-col gap-4 rounded-2xl border border-l-4 border-slate-100 bg-white p-4 sm:p-5 shadow-sm',
        status.rail,
      )}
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
        <section aria-label={`Health notes for ${fullName}`} className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-amber-900">
            <MaterialIcon name="health_and_safety" size={18} className="text-amber-700" />
            Health notes
          </h3>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">{swimmer.notes}</p>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onLogProgress}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-800 focus-visible:ring-offset-2 sm:w-auto"
        >
          <MaterialIcon name="photo_camera" size={20} />
          Log progress
        </button>
        {onOpenSignedForm ? (
          <button
            type="button"
            onClick={onOpenSignedForm}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-100"
          >
            <MaterialIcon name="picture_as_pdf" size={16} />
            Signed form
          </button>
        ) : null}
        {phone ? (
          <a
            href={`tel:${phone}`}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-sky-700 hover:bg-slate-50"
          >
            <MaterialIcon name="call" size={16} />
            Call parent
          </a>
        ) : null}
      </div>

      {mark !== 'unmarked' && <button type="button" disabled={savingAttendance} className="min-h-11 text-sm font-semibold text-sky-800" aria-label={`Clear attendance for ${fullName}`} onClick={() => onMarkAttendance('unmarked')}>Clear attendance</button>}
      <div role="group" aria-label={`Attendance for ${fullName}`} className="grid grid-cols-2 gap-2">
        {(
          [
            { value: 'present', label: 'Present', icon: 'check', color: 'bg-sky-700 hover:bg-sky-700', ring: 'ring-sky-700' },
            { value: 'absent', label: 'Absent', icon: 'close', color: 'bg-red-600 hover:bg-red-700', ring: 'ring-red-300' },
          ] as const
        ).map((option) => {
          const selected = mark === option.value
          return (
            <button
              key={option.value}
              type="button"
              disabled={savingAttendance}
              aria-pressed={selected}
              onClick={() => onMarkAttendance(option.value)}
              className={cn(
                'flex h-14 items-center justify-center gap-1.5 rounded-lg text-base font-bold text-white shadow-sm transition-all active:scale-[0.98]',
                option.color,
                selected && `ring-4 ${option.ring}`,
              )}
            >
              <MaterialIcon name={selected ? 'check_circle' : option.icon} size={22} filled={selected} />
              {selected && savingAttendance ? 'Saving…' : selected ? `Marked ${option.label.toLowerCase()}` : option.label}
            </button>
          )
        })}
      </div>
    </article>
  )
}
