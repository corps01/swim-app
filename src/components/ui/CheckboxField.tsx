import { Checkbox } from '@cladd-ui/react'
import { useId, type ReactNode } from 'react'
import { cn } from '../../lib/cn'

export function CheckboxField({ checked, onChange, required, children, className }: {
  checked: boolean
  onChange: (checked: boolean) => void
  required?: boolean
  children: ReactNode
  className?: string
}) {
  const id = useId()
  return <label htmlFor={id} className={cn('flex min-h-11 min-w-0 items-center gap-3 text-sm text-on-surface', className)}>
    <Checkbox as="span" inputId={id} checked={checked} onChange={onChange} required={required} />
    <span className="min-w-0">{children}</span>
  </label>
}
