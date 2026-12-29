import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

type CardVariant = 'elevated' | 'muted' | 'plain'

const variants: Record<CardVariant, string> = {
  elevated: 'rounded-2xl bg-surface-container-low p-card-padding',
  muted: 'rounded-2xl bg-surface-container-low p-4',
  plain: 'flat-section',
}

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant
}

export function Card({
  variant = 'elevated',
  className,
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-stack-base text-on-surface',
        variants[variant],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}
