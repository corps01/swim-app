import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger'
export type SessionStatus = 'completed' | 'missing' | 'cannot-attend'

const sessionStatus: Record<SessionStatus, { tone: BadgeTone; label: string }> = {
  completed: { tone: 'success', label: 'Completed' },
  missing: { tone: 'warning', label: 'Missing' },
  'cannot-attend': { tone: 'danger', label: 'Cannot Attend' },
}

export const badgeTones: Record<BadgeTone, string> = {
  neutral: 'bg-surface-container text-on-surface-variant',
  primary: 'bg-primary text-on-primary',
  success: 'bg-success-surface text-success',
  warning: 'bg-warning-surface text-warning',
  danger: 'bg-danger-surface text-error',
}

export const badgeShape = 'inline-flex w-fit max-w-full shrink-0 items-center justify-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold leading-5'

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
  const classes = cn(badgeShape, badgeTones[resolvedTone], className)

  if (onClick) {
    const ariaLabel = props['aria-label']
    return (
      <button type="button" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full" onClick={onClick} aria-label={typeof ariaLabel === 'string' ? ariaLabel : undefined}>
        <span className={classes}>{label}</span>
      </button>
    )
  }

  return (
    <span className={classes} {...props}>
      {label}
    </span>
  )
}
