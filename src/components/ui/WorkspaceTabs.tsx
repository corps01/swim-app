import { cn } from '../../lib/cn'
import { MaterialIcon } from './MaterialIcon'

export function WorkspaceTabs<T extends string>({ id, label, items, active, onSelect, className }: {
  id: string
  label: string
  items: readonly { id: T; label: string; icon?: string }[]
  active: T
  onSelect: (id: T) => void
  className?: string
}) {
  return (
    <div role="tablist" aria-label={label}
      className={cn('grid gap-1 rounded-xl bg-surface-container p-1', className)}
      onKeyDown={event => {
        const index = items.findIndex(item => event.target instanceof HTMLElement && event.target.id === `${id}-${item.id}`)
        if (index < 0) return
        const next = event.key === 'ArrowRight' ? (index + 1) % items.length
          : event.key === 'ArrowLeft' ? (index + items.length - 1) % items.length
          : event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : null
        if (next === null) return
        event.preventDefault()
        event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
        onSelect(items[next].id)
      }}>
      {items.map(item => (
        <button key={item.id} id={`${id}-${item.id}`} type="button" role="tab" tabIndex={active === item.id ? 0 : -1}
          aria-selected={active === item.id} aria-controls={`${id}-panel`} onClick={() => onSelect(item.id)}
          className={cn('inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:text-sm',
            active === item.id ? 'bg-surface text-action shadow-sm' : 'text-on-surface-variant hover:bg-surface-dim')}>
          {item.icon && <MaterialIcon name={item.icon} size={18} className="hidden sm:inline-block" />}
          {item.label}
        </button>
      ))}
    </div>
  )
}
