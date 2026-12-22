import { Switch as CladdSwitch } from '@cladd-ui/react'
import { cn } from '../../lib/cn'

export interface SwitchProps {
  checked: boolean
  onChange?: (checked: boolean) => void
  label?: string
  disabled?: boolean
  className?: string
}

export function Switch({ checked, onChange, label, disabled = false, className }: SwitchProps) {
  return (
    <CladdSwitch
      checked={checked}
      size="md"
      color="brand"
      aria-label={label}
      disabled={disabled}
      onChange={value => onChange?.(value)}
      className={cn('relative shrink-0 before:absolute before:inset-x-0 before:top-1/2 before:h-11 before:-translate-y-1/2', className)}
    />
  )
}
