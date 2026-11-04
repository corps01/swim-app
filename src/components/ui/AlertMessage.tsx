import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface AlertMessageProps {
  children: ReactNode
  className?: string
}

/** Inline error block. */
export function AlertMessage({ children, className }: AlertMessageProps) {
  return (
    <p role="alert" className={cn('rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800', className)}>
      {children}
    </p>
  )
}
