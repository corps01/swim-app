import { useState } from 'react'
import type { SessionDeckSwimmer } from '../../lib/api/sessionDeck'
import type { DeckFitness } from '../../lib/api/budsClearance'
import type { AttendanceMark } from '../../lib/sessionAttendance'
import { getDeckClearanceState, type DeckClearanceStatus } from '../../utils/healthClearance'
import { assignedSlotLabel, formatSlotAssignments } from '../../lib/classSchedule'
import { MaterialIcon, ProfileAvatar, StatusBadge, type StatusTone } from '../ui'
import { cn } from '../../lib/cn'

interface DeckSwimmerCardProps {
  swimmer: SessionDeckSwimmer
  mark: AttendanceMark
  formPending: boolean
  checksAvailable: boolean
  fitness?: DeckFitness | null
  onOpenSwimmer?: () => void
  onOpenSignedForm?: () => void
  onMarkAttendance: (mark: 'present' | 'absent') => void
  onLogProgress: () => void
}

const STATUS_STYLES: Record<DeckClearanceStatus, { tone: StatusTone; rail: string; text: string }> = {
  UNKNOWN: { tone: 'neutral', rail: 'border-l-slate-300', text: 'text-slate-600' },
  CLEARED: { tone: 'positive', rail: 'border-l-cyan-700', text: 'text-cyan-800' },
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
  onMarkAttendance,
  onLogProgress,
}: DeckSwimmerCardProps) {
  const [notesOpen, setNotesOpen] = useState(false)
  const clearance = getDeckClearanceState({ formPending, checksAvailable }, fitness)
  const status = STATUS_STYLES[clearance.status]
  const fullName = `${swimmer.firstName} ${swimmer.lastName}`.trim()
  const phone = swimmer.parentPhone?.replace(/\s/g, '') || null
  const hasNotes = swimmer.notes.trim().length > 0
  const slotLabel =
    assignedSlotLabel(swimmer.slotStartTime, swimmer.slotIntervalMinutes) ??
    formatSlotAssignments(swimmer.slotAssignments, swimmer.slotIntervalMinutes)
  const meta = [slotLabel, `Parent: ${swimmer.parentName}`, phone ? null : 'No phone on file'].filter(Boolean).join(' · ')

  return (
    <article
      aria-label={`${fullName}, ${clearance.label}`}
      className={cn(
        'flex flex-col gap-4 rounded-2xl border border-l-4 border-slate-100 bg-white p-5 shadow-sm',
        status.rail,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <ProfileAvatar firstName={swimmer.firstName} lastName={swimmer.lastName} size="md" />
          <div className="min-w-0">
            {onOpenSwimmer ? (
              <button
                type="button"
                onClick={onOpenSwimmer}
                className="block max-w-full truncate text-left text-lg font-bold text-slate-900 hover:text-cyan-800"
              >
                {fullName}
              </button>
            ) : (
              <h3 className="truncate text-lg font-bold text-slate-900">{fullName}</h3>
            )}
            <p className="truncate text-sm text-slate-600">{meta}</p>
          </div>
        </div>
        <StatusBadge tone={status.tone}>{clearance.label}</StatusBadge>
      </div>

      <p className={cn('flex items-start gap-1.5 text-sm', status.text)}>
        <MaterialIcon name={clearance.icon} size={18} className="mt-px shrink-0" />
        {clearance.detail}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {hasNotes ? (
          <button
            type="button"
            aria-expanded={notesOpen}
            onClick={() => setNotesOpen((open) => !open)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 text-sm font-semibold text-amber-900 hover:bg-amber-100"
          >
            <MaterialIcon name="health_and_safety" size={16} className="text-amber-600" />
            Health notes
            <MaterialIcon
              name="expand_more"
              size={16}
              className={cn('transition-transform duration-200', notesOpen && 'rotate-180')}
            />
          </button>
        ) : null}
        {onOpenSignedForm ? (
          <button
            type="button"
            onClick={onOpenSignedForm}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-400 bg-emerald-50 px-3 text-sm font-semibold text-cyan-800 hover:bg-emerald-100"
          >
            <MaterialIcon name="picture_as_pdf" size={16} />
            Signed form
          </button>
        ) : null}
        <button
          type="button"
          onClick={onLogProgress}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-cyan-800 hover:bg-slate-50"
        >
          <MaterialIcon name="photo_camera" size={16} />
          Log progress
        </button>
        {phone ? (
          <a
            href={`tel:${phone}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-cyan-800 hover:bg-slate-50"
          >
            <MaterialIcon name="call" size={16} />
            Call parent
          </a>
        ) : null}
      </div>

      {hasNotes && notesOpen ? (
        <p className="whitespace-pre-wrap rounded-xl bg-amber-50 px-4 py-3 text-sm leading-relaxed text-slate-800">
          {swimmer.notes}
        </p>
      ) : null}

      <div role="group" aria-label={`Attendance for ${fullName}`} className="grid grid-cols-2 gap-2">
        {(
          [
            { value: 'present', label: 'Present', icon: 'check', color: 'bg-cyan-700 hover:bg-cyan-700', ring: 'ring-cyan-700' },
            { value: 'absent', label: 'Absent', icon: 'close', color: 'bg-red-600 hover:bg-red-700', ring: 'ring-red-300' },
          ] as const
        ).map((option) => {
          const selected = mark === option.value
          const faded = mark !== 'unmarked' && !selected
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onMarkAttendance(option.value)}
              className={cn(
                'flex h-14 items-center justify-center gap-1.5 rounded-lg text-base font-bold text-white shadow-sm transition-all active:scale-[0.98]',
                option.color,
                selected && `ring-4 ${option.ring}`,
                faded && 'opacity-40',
              )}
            >
              <MaterialIcon name={selected ? 'check_circle' : option.icon} size={22} filled={selected} />
              {selected ? `Marked ${option.label.toLowerCase()}` : option.label}
            </button>
          )
        })}
      </div>
    </article>
  )
}
