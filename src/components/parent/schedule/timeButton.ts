import { cn } from '../../../lib/cn'

export const timeButton = (selected: boolean) => cn('min-h-11 rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
  selected ? 'bg-primary text-white' : 'border border-control-border bg-surface text-on-surface hover:bg-surface-container-low')
