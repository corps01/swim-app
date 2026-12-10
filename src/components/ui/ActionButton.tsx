import { Button, type ButtonProps } from './Button'
import { cn } from '../../lib/cn'

/** Flat, rectangular actions for the canonical card-based screens. */
export function ActionButton({ variant = 'primary', className, ...props }: ButtonProps) {
 return <Button {...props} variant={variant} className={cn(
 'h-auto min-h-11 rounded-lg px-4 py-2 shadow-none hover:shadow-none',
 variant === 'primary' ? 'bg-none bg-teal-700 text-white hover:bg-teal-800'
 : variant === 'secondary' ? 'border border-slate-300 bg-white text-teal-800 hover:bg-slate-50'
 : 'text-teal-800',
 className,
 )} />
}
