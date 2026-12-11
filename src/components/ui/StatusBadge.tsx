import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export type StatusTone = 'positive' | 'attention' | 'danger' | 'neutral'

const tones: Record<StatusTone, string> = {
  positive: 'border border-emerald-200 bg-emerald-50 text-emerald-700',
  attention: 'border border-amber-200 bg-amber-50 text-amber-800',
  danger: 'border border-red-200 bg-red-50 text-red-700',
  neutral: 'border border-slate-200 bg-slate-100 text-slate-700',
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
