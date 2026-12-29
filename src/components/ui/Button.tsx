import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Button as CladdButton } from '@cladd-ui/react'
import { cn } from '../../lib/cn'
import { secondaryButtonAppearance } from './styles'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'icon'
type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  fullWidth?: boolean
  leadingIcon?: ReactNode
  trailingIcon?: ReactNode
}

const variants: Record<ButtonVariant, 'solid-fill' | 'solid' | 'transparent'> = {
  primary: 'solid-fill',
  secondary: 'solid',
  ghost: 'transparent',
  icon: 'transparent',
}

const sizes: Record<ButtonSize, 'xl' | '2xl'> = {
  sm: 'xl',
  md: '2xl',
  lg: '2xl',
}

const appearance: Record<ButtonVariant, string> = {
  primary: 'bg-primary !text-on-primary hover:bg-primary-hover',
  secondary: secondaryButtonAppearance,
  ghost: 'h-auto px-3 text-label-md text-action hover:bg-surface-container',
  icon: 'size-11 rounded-full p-0 text-action hover:bg-surface-container',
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
  return (
    <CladdButton
      type={type}
      disabled={disabled}
      variant={variants[variant]}
      size={sizes[size]}
      outline={false}
      rounded={variant === 'icon'}
      square={variant === 'icon'}
      className={cn(
        'min-h-11 min-w-11 max-w-full rounded-lg whitespace-normal text-center shadow-none hover:shadow-none',
        // Cladd pads an inner span too; keep one padding so labels line up and fit narrow phones.
        variant !== 'icon' && 'px-4 [&>span]:!px-0',
        size === 'md' && 'min-h-12',
        size === 'lg' && 'min-h-[52px] px-5',
        appearance[variant],
        fullWidth && 'w-full',
        className,
        variant === 'primary' && '!text-on-primary disabled:opacity-50',
      )}
      {...props}
    >
      {leadingIcon}
      {children}
      {trailingIcon}
    </CladdButton>
  )
}
