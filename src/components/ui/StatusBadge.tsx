import type { ReactNode } from 'react'
import { Chip } from '@cladd-ui/react'
import { cn } from '../../lib/cn'

export type StatusTone = 'positive' | 'attention' | 'danger' | 'neutral'

const tones: Record<StatusTone, 'green' | 'orange' | 'red' | 'neutral'> = {
  positive: 'green',
  attention: 'orange',
  danger: 'red',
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
    <Chip
      size="sm"
      color={tones[tone]}
      className={cn('uppercase tracking-wide', className)}
    >
      {children}
    </Chip>
  )
}
