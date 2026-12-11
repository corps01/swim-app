import { MaterialIcon, Switch } from '../ui'

interface SettingsToggleProps {
  title: string
  description: string
  icon: string
  checked: boolean
  disabled?: boolean
  onChange?: (checked: boolean) => void
}

export function SettingsToggle({
  title,
  description,
  icon,
  checked,
  disabled = false,
  onChange,
}: SettingsToggleProps) {
  return (
    <div className="flex min-h-11 items-center gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-container text-primary">
        <MaterialIcon name={icon} size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-label-lg text-on-surface">{title}</span>
        <span className="block text-body-sm text-on-surface-variant">{description}</span>
      </span>
      <Switch checked={checked} onChange={onChange} label={title} disabled={disabled} />
    </div>
  )
}
