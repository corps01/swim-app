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
      className={cn('shrink-0', className)}
    />
  )
}
