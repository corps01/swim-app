import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export interface FieldProps {
  id: string
  label?: string
  hint?: ReactNode
  error?: string
  className?: string
  children: ReactNode
}

export function Field({
  id,
  label,
  hint,
  error,
  className,
  children,
}: FieldProps) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      {label || hint || error ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          {label ? (
            <label htmlFor={id} className="text-label-md text-on-surface">
              {label}
            </label>
          ) : (
            <span />
          )}
          {error ? (
            <div className="min-w-0 break-words text-label-sm text-error" role="status" title={error}>{error}</div>
          ) : hint ? <div className="text-label-sm text-primary">{hint}</div> : null}
        </div>
      ) : null}
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="sr-only">
          {error}
        </p>
      ) : null}
    </div>
  )
}
