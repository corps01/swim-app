import { APP_NAME } from '../../lib/brand'
import { cn } from '../../lib/cn'
import { MaterialIcon } from '../ui'
import { profileInitials } from '../ui/profileInitials'
import { BrandLogo } from '../layout/BrandLogo'
import type { InstructorBranding } from '../../types/branding'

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
  settingsHref?: string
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

export function DesktopSidebar({ items, activeHref, onNavigate, ariaLabel, settingsHref, brandName = APP_NAME, accountRole, accountName, branding }: TabNavProps & {
  brandName?: string
  accountRole: 'parent' | 'instructor'
  accountName?: string
  branding?: InstructorBranding
}) {
  const isParent = accountRole === 'parent'
  const displayName = accountName?.trim() || (isParent ? 'Parent' : 'Instructor')
  const workspace = isParent ? 'Family workspace' : 'Instructor workspace'
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden h-dvh w-64 flex-col pt-safe pb-safe overflow-y-auto bg-[#0B2545] text-white md:flex" aria-label={ariaLabel}>
      <div className="border-b border-white/10 px-5 py-5">{branding ? <BrandLogo branding={branding} size="sm" className="[&_*]:!text-white" /> : <div className="flex items-center gap-3"><div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-pool-cerulean"><MaterialIcon name="pool" size={22} /></div><p className="truncate text-sm font-bold">{brandName}</p></div>}<p className="mt-2 text-[11px] font-semibold tracking-wide text-sky-200">Workspace</p></div>
      <nav className="flex w-full flex-1 flex-col gap-1 px-4 py-5 pb-safe">
        <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-white/60">Navigate</p>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.href)}
            className={cn(
              'flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-label-lg transition-colors',
              activeHref === item.href
                ? 'bg-sky-200 font-bold !text-[#0B2545]'
                : 'text-white/85 hover:bg-[#13315C] hover:text-white',
            )}
            aria-current={activeHref === item.href ? 'page' : undefined}
          >
            <MaterialIcon name={item.icon} size={22} />
            <span>{item.label}</span>
          </button>
        ))}
        {settingsHref ? (
          <button
              type="button"
              onClick={() => onNavigate(settingsHref)}
              className={cn(
                'flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-label-lg transition-colors',
                activeHref === settingsHref
                  ? 'bg-sky-200 font-bold !text-[#0B2545]'
                  : 'text-white/85 hover:bg-[#13315C] hover:text-white',
              )}
              aria-current={activeHref === settingsHref ? 'page' : undefined}
            >
              <MaterialIcon name="settings" size={22} />
              <span>Settings</span>
          </button>
        ) : null}
      </nav>
      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-3 rounded-xl bg-[#13315C] p-3">
          <div aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-sky-200 text-xs font-bold text-[#0B2545]">
            {profileInitials(displayName)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold">{displayName}</p>
            <p className="truncate text-[11px] text-white/65">{workspace}</p>
          </div>
        </div>
      </div>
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
