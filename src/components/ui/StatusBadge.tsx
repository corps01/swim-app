import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { badgeShape, badgeTones, type BadgeTone } from './Badge'

export type StatusTone = 'positive' | 'attention' | 'danger' | 'neutral'

const tones: Record<StatusTone, BadgeTone> = {
  positive: 'success',
  attention: 'warning',
  danger: 'danger',
  neutral: 'neutral',
}

export interface StatusBadgeProps {
  tone: StatusTone
  children: ReactNode
  className?: string
}

/** Rectangular status label for lists and history (see docs/DESIGN_PRINCIPLES.md). */
export function StatusBadge({ tone, children, className }: StatusBadgeProps) {
  return (
    <span className={cn(badgeShape, 'rounded-md', badgeTones[tones[tone]], className)}>{children}</span>
  )
}
