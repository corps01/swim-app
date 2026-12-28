import { profileInitials } from './profileInitials'
import { useState } from 'react'
import { cn } from '../../lib/cn'

/** Soft tints with dark initials, so people are told apart without competing with buttons. */
const PROFILE_COLORS = [
  'bg-sky-100 text-sky-900',
  'bg-emerald-100 text-emerald-900',
  'bg-amber-100 text-amber-900',
  'bg-rose-100 text-rose-900',
  'bg-violet-100 text-violet-900',
  'bg-slate-200 text-slate-800',
] as const

const sizes = {
  xs: 'size-6 text-xs',
  sm: 'size-8 text-xs',
  md: 'size-12 text-label-lg',
  lg: 'size-14 text-headline-sm',
  xl: 'size-16 text-headline-sm',
  '2xl': 'size-24 text-headline-md',
} as const

export type ProfileAvatarSize = keyof typeof sizes

interface ProfileAvatarProps {
  name?: string
  firstName?: string
  lastName?: string
  avatarUrl?: string | null
  size?: ProfileAvatarSize
  className?: string
}

function colorForProfile(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i++) hash = (hash + seed.charCodeAt(i) * (i + 1)) % PROFILE_COLORS.length
  return PROFILE_COLORS[hash] ?? PROFILE_COLORS[0]
}

export function ProfileAvatar({ name, firstName, lastName, avatarUrl, size = 'md', className }: ProfileAvatarProps) {
  const seed = `${firstName ?? ''} ${lastName ?? ''} ${name ?? ''}`.trim() || 'profile'
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-bold',
        colorForProfile(seed),
        sizes[size],
        className,
      )}
      aria-hidden
    >
      {avatarUrl && failedUrl !== avatarUrl ? <img src={avatarUrl} alt="" className="size-full rounded-full object-cover" onError={() => setFailedUrl(avatarUrl)} /> : profileInitials(name, firstName, lastName)}
    </span>
  )
}
