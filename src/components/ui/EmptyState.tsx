import { MaterialIcon } from './MaterialIcon'
import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface EmptyStateProps {
  title: string
  icon?: string
  /** The next step the user can take. */
  description?: ReactNode
  action?: ReactNode
  className?: string
}

export function EmptyState({ icon = 'inbox', title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn('min-w-0 rounded-xl bg-slate-50 px-4 py-6 text-center', className)}>
      <span className="mx-auto mb-3 grid size-11 place-items-center rounded-xl bg-secondary-fixed text-sky-800">
        <MaterialIcon name={icon} size={23} />
      </span>
      <p className="font-semibold text-primary">{title}</p>
      {description ? <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">{description}</p> : null}
      {action ? <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  )
}
