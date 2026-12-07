import { cn } from '../../lib/cn'
import { MaterialIcon } from '../ui'

export interface TabNavItem {
  id: string
  label: string
  icon: string
  href: string
}

interface TabNavProps {
  items: TabNavItem[]
  activeHref: string
  onNavigate: (href: string) => void
  ariaLabel: string
}

export function MobileTabNav({ items, activeHref, onNavigate, ariaLabel }: TabNavProps) {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-50 bg-surface-container-lowest/90 pb-safe backdrop-blur-xl md:hidden"
      aria-label={ariaLabel}
    >
      <div className="mx-auto flex h-16 max-w-md items-stretch justify-around px-gutter-mobile">
        {items.map((item) => (
          <TabButton
            key={item.id}
            item={item}
            active={activeHref === item.href}
            onNavigate={onNavigate}
            layout="mobile"
          />
        ))}
      </div>
    </nav>
  )
}

export function DesktopTabNav({ items, activeHref, onNavigate, ariaLabel }: TabNavProps) {
  return (
    <nav className="hidden md:flex lg:hidden md:items-center md:gap-1" aria-label={ariaLabel}>
      {items.map((item) => (
        <TabButton
          key={item.id}
          item={item}
          active={activeHref === item.href}
          onNavigate={onNavigate}
          layout="desktop"
        />
      ))}
    </nav>
  )
}

export function DesktopSidebar({ items, activeHref, onNavigate, ariaLabel }: TabNavProps) {
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-outline-variant/40 bg-surface-container-lowest/95 pt-[calc(4rem+env(safe-area-inset-top))] backdrop-blur-xl lg:flex" aria-label={ariaLabel}>
      <nav className="flex w-full flex-col gap-1 overflow-y-auto px-4 py-5 pb-safe">
        <p className="px-3 pb-2 text-label-sm font-bold uppercase tracking-wider text-on-surface-variant">Navigate</p>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.href)}
            className={cn(
              'flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-label-lg transition-colors',
              activeHref === item.href
                ? 'bg-primary-fixed/50 font-bold text-primary'
                : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface',
            )}
            aria-current={activeHref === item.href ? 'page' : undefined}
          >
            <MaterialIcon name={item.icon} size={22} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
    </aside>
  )
}

function TabButton({
  item,
  active,
  onNavigate,
  layout,
}: {
  item: TabNavItem
  active: boolean
  onNavigate: (href: string) => void
  layout: 'mobile' | 'desktop'
}) {
  if (layout === 'desktop') {
    return (
      <button
        type="button"
        onClick={() => onNavigate(item.href)}
        className={cn(
          'flex items-center gap-2 rounded-full px-4 py-2 text-label-md transition-colors',
          active
            ? 'bg-primary-fixed/40 font-bold text-primary'
            : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface',
        )}
        aria-current={active ? 'page' : undefined}
      >
        <MaterialIcon name={item.icon} size={20} />
        {item.label}
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={() => onNavigate(item.href)}
      className={cn(
        'flex min-h-12 min-w-12 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1 transition-colors',
        active ? 'font-bold text-primary' : 'text-on-surface-variant',
      )}
      aria-current={active ? 'page' : undefined}
    >
      <MaterialIcon name={item.icon} size={24} />
      <span className="text-label-sm">{item.label}</span>
    </button>
  )
}
