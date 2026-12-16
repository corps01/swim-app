import { cn } from '../../lib/cn'
import type { InstructorBranding } from '../../types/branding'
import brandLogo from '../../assets/brand-logo.png'

interface BrandLogoProps {
  branding: InstructorBranding
  size?: 'sm' | 'lg'
  className?: string
}

export function BrandLogo({ branding, size = 'sm', className }: BrandLogoProps) {
  const compact = size === 'sm'
  return (
    <div className={cn('flex min-w-0 items-center gap-2', className)}>
      <div className={cn(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-fixed text-primary',
        compact ? 'size-9' : 'size-20',
      )}>
        {branding.logoUrl ? (
          <img src={branding.logoUrl} alt="" className="size-full object-contain" />
        ) : (
          <img src={brandLogo} alt="" className="size-full object-contain" />
        )}
      </div>
      <span className={cn(
        'truncate font-extrabold tracking-tight text-on-surface',
        compact ? 'max-w-[11rem] text-sm' : 'max-w-[18rem] text-3xl',
      )}>
        {branding.businessName}
      </span>
    </div>
  )
}
