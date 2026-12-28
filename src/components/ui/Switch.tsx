import { cn } from '../../lib/cn'

export interface SwitchProps {
  checked: boolean
  onChange?: (checked: boolean) => void
  label?: string
  disabled?: boolean
  className?: string
}

/** On/off control with a 44px target. Drawn here because Cladd's thumb and track sizes are missing from this Tailwind build. */
export function Switch({ checked, onChange, label, disabled = false, className }: SwitchProps) {
  return (
    <label className={cn('relative inline-flex min-h-11 shrink-0 items-center', disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer', className)}>
      <input type="checkbox" role="switch" aria-label={label} checked={checked} disabled={disabled}
        onChange={event => onChange?.(event.target.checked)} className="peer sr-only" />
      <span aria-hidden="true"
        className="h-7 w-12 rounded-full bg-slate-400 transition-colors peer-checked:bg-primary peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary" />
      <span aria-hidden="true"
        className="pointer-events-none absolute left-0.5 top-1/2 size-6 -translate-y-1/2 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none peer-checked:translate-x-5" />
    </label>
  )
}
