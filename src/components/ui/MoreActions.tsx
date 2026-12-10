import { useRef } from 'react'
import { cn } from '../../lib/cn'
import { MaterialIcon } from './MaterialIcon'

export interface MoreAction {
  label: string
  icon: string
  onSelect: () => void
  destructive?: boolean
  disabled?: boolean
}

/** Native disclosure keeps commands keyboard accessible and in normal document flow. */
export function MoreActions({ label = 'More actions', items, className }: {
  label?: string
  items: MoreAction[]
  className?: string
}) {
  const details = useRef<HTMLDetailsElement>(null)
  const summary = useRef<HTMLElement>(null)
  const ordered = [...items.filter(item => !item.destructive), ...items.filter(item => item.destructive)]
  return <details ref={details} className={cn('group min-w-0', className)} onKeyDown={event => {
    if (event.key === 'Escape' && details.current?.open) {
      event.preventDefault()
      details.current.open = false
      summary.current?.focus()
    }
  }}>
    <summary ref={summary} aria-label={label} title={label}
      className="ml-auto flex size-11 cursor-pointer list-none items-center justify-center rounded-lg border border-slate-200 bg-white text-teal-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 [&::-webkit-details-marker]:hidden">
      <MaterialIcon name="more_horiz" size={22}/>
    </summary>
    <div role="group" aria-label={label} className="mt-2 min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-1">
      {ordered.map(item => <button key={item.label} type="button" disabled={item.disabled}
        className={cn('flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-700 disabled:cursor-not-allowed disabled:opacity-50', item.destructive ? 'text-red-800' : 'text-slate-700')}
        onClick={() => {
          if (details.current) details.current.open = false
          summary.current?.focus()
          item.onSelect()
        }}>
        <MaterialIcon name={item.icon} size={18}/><span className="min-w-0 break-words">{item.label}</span>
      </button>)}
    </div>
  </details>
}
