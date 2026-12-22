import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

type CardVariant = 'elevated' | 'muted' | 'outline'

const variants: Record<CardVariant, string> = {
  elevated: 'border border-border bg-white p-card-padding shadow-sm',
  muted: 'bg-surface-container-low p-4 shadow-sm',
  outline: 'border border-border bg-white p-card-padding',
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
        'flex min-w-0 flex-col gap-stack-base rounded-2xl text-on-surface',
        variants[variant],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}
