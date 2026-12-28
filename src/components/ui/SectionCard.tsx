import { useId, type ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { MaterialIcon } from './MaterialIcon'

export interface SectionCardProps {
  title: string
  /** Material symbol shown before the title. */
  icon?: string
  /** Item count shown beside the title. */
  count?: number
  description?: ReactNode
  /** Control on the right of the header (e.g. a date picker). */
  action?: ReactNode
  children: ReactNode
  className?: string
}

/** White card with an icon heading, optional count/description, and a header action. */
export function SectionCard({ title, icon, count, description, action, children, className }: SectionCardProps) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className={cn('min-w-0 rounded-2xl border border-border bg-white p-4 sm:p-5 shadow-sm', className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="flex items-center gap-1.5 font-bold text-slate-900">
            {icon ? <MaterialIcon name={icon} size={20} className="text-slate-500" /> : null}
            {title}
            {count != null ? <span className="ml-0.5 text-sm font-normal text-slate-500">{count}</span> : null}
          </h2>
          {description ? <p className="mt-0.5 text-sm text-slate-600">{description}</p> : null}
        </div>
        {action}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}
