import { Button, type ButtonProps } from './Button'
import { cn } from '../../lib/cn'

/** Flat, rectangular actions for the canonical card-based screens. */
export function ActionButton({ variant = 'primary', className, ...props }: ButtonProps) {
 return <Button {...props} variant={variant} className={cn(
 'h-auto min-h-11 rounded-lg px-4 py-2 shadow-none hover:shadow-none',
 variant === 'primary' ? 'bg-ocean-navy text-white hover:bg-ocean-navy-hover'
 : variant === 'secondary' ? 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
 : 'text-pool-cerulean',
 className,
 variant === 'primary' && '!text-white disabled:opacity-50',
 )} />
}
