import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/cn'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'icon'
type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  leadingIcon?: ReactNode
  trailingIcon?: ReactNode
}

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-ocean-navy text-white shadow-sm hover:bg-ocean-navy-hover hover:shadow-md',
  secondary: 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50',
  ghost: 'min-h-11 min-w-11 h-auto rounded-lg bg-transparent px-3 text-label-md text-pool-cerulean shadow-none hover:bg-aqua-mist hover:text-ocean-navy',
  icon: 'size-11 rounded-full bg-transparent p-0 text-outline shadow-none hover:text-on-surface',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-11 px-4 text-label-md',
  md: 'h-12 px-4 text-label-md',
  lg: 'h-[52px] px-4 text-label-lg',
}

export function Button({
  variant = 'primary',
  size = 'lg',
  fullWidth = false,
  leadingIcon,
  trailingIcon,
  className,
  type = 'button',
  disabled,
  children,
  ...props
}: ButtonProps) {
  const bare = variant === 'ghost' || variant === 'icon'

  return (
    <button
      type={type}
      disabled={disabled}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pool-cerulean focus-visible:ring-offset-2 motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none',
        bare ? 'active:scale-100' : 'active:scale-[0.98] disabled:active:scale-100',
        bare ? null : sizes[size],
        variants[variant],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {leadingIcon}
      {children}
      {trailingIcon}
    </button>
  )
}
