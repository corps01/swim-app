import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export type StatusTone = 'positive' | 'attention' | 'danger' | 'neutral'

const tones: Record<StatusTone, string> = {
  positive: 'bg-emerald-50 text-cyan-800',
  attention: 'bg-amber-100 text-amber-900',
  danger: 'bg-red-100 text-red-800',
  neutral: 'bg-slate-100 text-slate-700',
}

export interface StatusBadgeProps {
  tone: StatusTone
  children: ReactNode
  className?: string
}

/** Rectangular status label for lists and history (see docs/DESIGN_PRINCIPLES.md). */
export function StatusBadge({ tone, children, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center rounded-md px-2 text-[11px] font-extrabold uppercase tracking-wide',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
