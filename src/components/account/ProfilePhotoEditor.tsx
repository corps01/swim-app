import { MaterialIcon, ProfileAvatar } from '../ui'

interface ProfilePhotoEditorProps {
  name: string
  avatarUrl?: string | null
  compact?: boolean
  size?: 'lg' | 'xl' | '2xl'
  onChange: (file: File | null) => void
}

export function ProfilePhotoEditor({ name, avatarUrl, size = 'lg', compact, onChange }: ProfilePhotoEditorProps) {
  const remove = avatarUrl ? <button type="button" className="-my-1 inline-flex min-h-11 items-center text-xs font-semibold text-red-700 hover:underline" onClick={() => onChange(null)}>Remove photo</button> : null
  return <div className="flex items-center gap-4">
    <div className="flex shrink-0 flex-col items-center">
      {/* The whole photo is the tap target. The camera badge only marks it. */}
      <label className="relative inline-flex cursor-pointer rounded-full focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2" title="Change photo (PNG, JPG or WebP up to 2 MB)">
        <ProfileAvatar name={name} avatarUrl={avatarUrl} size={size} />
        <span aria-hidden="true" className="absolute -bottom-1 -right-1 inline-flex size-7 items-center justify-center rounded-full border border-slate-200 bg-white text-primary shadow-sm">
          <MaterialIcon name="photo_camera" size={16} />
        </span>
        <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Change photo" onChange={(event) => { const file = event.target.files?.[0] ?? null; if (file) onChange(file); event.currentTarget.value = '' }} />
      </label>
      {compact && remove}
    </div>
    {!compact && <div className="min-w-0"><p className="text-sm font-semibold text-slate-900">Profile picture</p><p className="text-xs text-slate-500">PNG, JPG, or WebP · max 2 MB</p>{remove}</div>}
  </div>
}
