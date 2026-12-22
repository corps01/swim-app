import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react'
import { Chip } from '@cladd-ui/react'
import { cn } from '../../lib/cn'

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger'
export type SessionStatus = 'completed' | 'missing' | 'cannot-attend'

const sessionStatus: Record<SessionStatus, { tone: BadgeTone; label: string }> = {
  completed: { tone: 'success', label: 'Completed' },
  missing: { tone: 'warning', label: 'Missing' },
  'cannot-attend': { tone: 'danger', label: 'Cannot Attend' },
}

const tones: Record<BadgeTone, 'neutral' | 'brand' | 'green' | 'orange' | 'red'> = {
  neutral: 'neutral',
  primary: 'brand',
  success: 'green',
  warning: 'orange',
  danger: 'red',
}

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone
  status?: SessionStatus
  /** Kept so older call sites still type-check. Height is always the shared pill. */
  size?: 'sm' | 'md'
  onClick?: ButtonHTMLAttributes<HTMLButtonElement>['onClick']
  children?: ReactNode
}

export function Badge({
  tone = 'neutral',
  status,
  size: _size,
  className,
  children,
  onClick,
  ...props
}: BadgeProps) {
  const resolvedTone = status ? sessionStatus[status].tone : tone
  const label = children ?? (status ? sessionStatus[status].label : null)
  const classes = cn('uppercase tracking-wide', className, resolvedTone === 'primary' && '!text-white')

  if (onClick) {
    const ariaLabel = props['aria-label']
    return (
      <Chip as="button" type="button" size="sm" rounded color={tones[resolvedTone]} className={cn(classes, 'min-h-11 min-w-11')} onClick={onClick} aria-label={typeof ariaLabel === 'string' ? ariaLabel : undefined}>
        {label}
      </Chip>
    )
  }

  return (
    <Chip size="sm" rounded color={tones[resolvedTone]} className={classes} {...props}>
      {label}
    </Chip>
  )
}
