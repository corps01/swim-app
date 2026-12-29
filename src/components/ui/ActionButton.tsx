import { Button, type ButtonProps } from './Button'
import { cn } from '../../lib/cn'

/** Flat, rectangular actions for the canonical card-based screens. */
export function ActionButton({ variant = 'primary', className, ...props }: ButtonProps) {
  return <Button {...props} variant={variant} className={cn(
    'h-auto min-h-11 py-2',
    variant === 'primary' || variant === 'secondary' ? 'px-5' : undefined,
    className,
  )} />
}
