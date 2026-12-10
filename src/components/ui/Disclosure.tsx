import { useState, type ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { MaterialIcon } from './MaterialIcon'

/** Secondary tools expand inline; primary workflows keep their existing URLs. */
export function Disclosure({ title, icon, children, defaultOpen = false, className, iconOnly = false }: {
  title: string
  icon?: string
  children: ReactNode
  defaultOpen?: boolean
  className?: string
  iconOnly?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return <details open={open} onToggle={event => setOpen(event.currentTarget.open)} className={cn('group rounded-xl border border-slate-200 bg-white', className)}>
    <summary title={iconOnly ? title : undefined} className={cn('flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-xl py-2 text-sm font-semibold text-teal-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 [&::-webkit-details-marker]:hidden', iconOnly ? 'w-11 justify-center' : 'px-3')}>
      {icon && <MaterialIcon name={icon} size={18}/>}
      <span className={iconOnly ? 'sr-only' : 'min-w-0 flex-1 break-words'}>{title}</span>
      {!iconOnly && <MaterialIcon name={open ? 'expand_less' : 'expand_more'} size={20}/>}
    </summary>
    <div className="border-t border-slate-100 p-3 sm:p-4">{children}</div>
  </details>
}
