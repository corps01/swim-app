import { MaterialIcon } from '../ui'
import { cn } from '../../lib/cn'
import { SkeletonLine } from '../ui/LoadingSkeleton'

interface HealthNotesCardProps {
  notes: string
  loading?: boolean
  /** Shown when there are no notes. */
  emptyText: string
  onEdit?: () => void
  className?: string
}

export function HealthNotesCard({ notes, loading = false, emptyText, onEdit, className }: HealthNotesCardProps) {
  const text = notes.trim()

  return (
    <section
      aria-labelledby="health-notes-title"
      className={cn(
        'flat-section',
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
      {loading ? <div className="mt-1 text-sm"><SkeletonLine label="Loading health notes" /></div> : text ? (
        <p className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-100 px-4 py-3 text-sm leading-relaxed text-slate-800">
          {text}
        </p>
      ) : (
        <p className="mt-1 text-sm text-slate-500">{emptyText}</p>
      )}
    </section>
  )
}
