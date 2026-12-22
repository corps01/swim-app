import { MaterialIcon, Switch } from '../ui'

interface SettingsToggleProps {
  title: string
  description: string
  icon: string
  tone: 'blue' | 'teal'
  checked: boolean
  disabled?: boolean
  onChange?: (checked: boolean) => void
}

export function SettingsToggle({
  title,
  description,
  icon,
  tone,
  checked,
  disabled = false,
  onChange,
}: SettingsToggleProps) {
  const iconStyle = tone === 'blue' ? 'bg-secondary-fixed text-sky-800' : 'bg-teal-100 text-teal-900'
  return (
    <div className={`flex min-h-11 items-center gap-3 rounded-xl p-3 transition-colors ${checked ? 'bg-aqua-mist-strong' : 'bg-slate-50'}`}>
      <span className={`grid size-9 shrink-0 place-items-center self-start rounded-xl ${iconStyle}`}>
        <MaterialIcon name={icon} size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-5 text-primary">{title}</span>
        <span className="mt-1 block text-xs leading-[1.125rem] text-on-surface-variant">{description}</span>
      </span>
      <Switch checked={checked} onChange={onChange} label={title} disabled={disabled} />
    </div>
  )
}
