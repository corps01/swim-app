import { MaterialIcon } from '../ui'
import { cn } from '../../lib/cn'

interface HealthNotesCardProps {
  notes: string
  /** Shown when there are no notes. */
  emptyText: string
  onEdit?: () => void
  variant?: 'card' | 'embedded'
  className?: string
}

export function HealthNotesCard({ notes, emptyText, onEdit, variant = 'card', className }: HealthNotesCardProps) {
  const text = notes.trim()

  return (
    <section
      aria-labelledby="health-notes-title"
      className={cn(
        variant === 'embedded'
          ? 'border-t border-slate-100 pt-4'
          : cn(
              'rounded-2xl border bg-white p-4 sm:p-5 shadow-sm',
              text ? 'border-amber-200 border-l-4 border-l-amber-400' : 'border-slate-100',
            ),
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="health-notes-title" className="flex items-center gap-1.5 font-bold text-slate-900">
          <MaterialIcon
            name="health_and_safety"
            size={20}
            className={text ? 'text-amber-600' : 'text-slate-400'}
          />
          Health notes
        </h2>
        {onEdit ? (
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-sky-700 hover:bg-slate-50"
          >
            <MaterialIcon name="edit" size={16} />
            Edit
          </button>
        ) : null}
      </div>
      {text ? (
        <p className="mt-3 whitespace-pre-wrap rounded-xl bg-amber-50 px-4 py-3 text-sm leading-relaxed text-slate-800">
          {text}
        </p>
      ) : (
        <p className="mt-3 text-sm text-slate-500">{emptyText}</p>
      )}
    </section>
  )
}
