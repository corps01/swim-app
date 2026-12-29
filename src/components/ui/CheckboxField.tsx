import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export function CheckboxField({ checked, onChange, required, children, className }: {
  checked: boolean
  onChange: (checked: boolean) => void
  required?: boolean
  children: ReactNode
  className?: string
}) {
  return <label className={cn('flex min-h-11 min-w-0 cursor-pointer items-center gap-3 text-sm text-on-surface', className)}>
    <input type="checkbox" className="size-5 shrink-0 cursor-pointer accent-primary" checked={checked} required={required}
      onChange={event => onChange(event.target.checked)} />
    <span className="min-w-0">{children}</span>
  </label>
}
