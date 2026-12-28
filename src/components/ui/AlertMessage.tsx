import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { MaterialIcon } from './MaterialIcon'

export interface AlertMessageProps {
  children: ReactNode
  className?: string
}

/** Inline error block. The icon carries the color; the block stays neutral. */
export function AlertMessage({ children, className }: AlertMessageProps) {
  return (
    <div role="alert" className={cn('flex min-w-0 items-start gap-2.5 rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-900', className)}>
      <MaterialIcon name="error" size={20} className="shrink-0 text-red-600" />
      <div className="min-w-0 break-words">{children}</div>
    </div>
  )
}
