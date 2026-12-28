import type { ReactNode } from 'react'
import { MaterialIcon } from '../ui'
import { ProfilePhotoEditor } from './ProfilePhotoEditor'

interface AccountPageFrameProps {
  name: string
  roleLabel: string
  compact?: boolean
  actions?: ReactNode
  avatarUrl?: string | null
  onAvatarChange?: (file: File | null) => void
  children: ReactNode
}

export function AccountPageFrame({ name, roleLabel, compact, actions, avatarUrl, onAvatarChange, children }: AccountPageFrameProps) {
  return (
    <div className="mx-auto w-full max-w-4xl px-margin-screen pb-12 pt-5">
      <header className={compact ? "mb-4 flex flex-col gap-5 rounded-2xl border border-sky-100 bg-gradient-to-br from-sky-50 to-white p-4 min-[440px]:flex-row min-[440px]:items-center min-[440px]:justify-between sm:p-6" : "mb-6 flex flex-col items-stretch gap-4 rounded-2xl border border-slate-100 bg-white p-4 sm:p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between"}>
        <div className="flex min-w-0 items-center gap-4">
          {onAvatarChange ? <ProfilePhotoEditor compact={compact} size={compact ? 'xl' : 'lg'} name={name} avatarUrl={avatarUrl} onChange={onAvatarChange} /> : <div className="flex items-center gap-4"><span className="text-sm font-semibold text-slate-900">{name}</span></div>}
          <div className="min-w-0 flex-1">
            <h1 className={compact ? "break-words text-xl font-bold text-primary sm:text-2xl" : "truncate text-2xl font-bold text-slate-900"}>{name}</h1>
            <p className="text-sm font-medium text-slate-500">{roleLabel}</p>
          </div>
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </header>
      {children}
    </div>
  )
}

export function AccountSectionHeading({ icon, children }: { icon: string; children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
      <MaterialIcon name={icon} size={20} className="text-sky-800" />
      {children}
    </h2>
  )
}
