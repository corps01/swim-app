import { MaterialIcon, ProfileAvatar } from '../ui'

interface ProfilePhotoEditorProps {
  name: string
  avatarUrl?: string | null
  compact?: boolean
  size?: 'lg' | 'xl' | '2xl'
  onChange: (file: File | null) => void
}

export function ProfilePhotoEditor({ name, avatarUrl, size = 'lg', compact, onChange }: ProfilePhotoEditorProps) {
  return <div className="flex flex-wrap items-center gap-3">
    <div className="flex shrink-0 flex-wrap items-center gap-1"><ProfileAvatar name={name} avatarUrl={avatarUrl} size={size} />
      <label className="focus-within:ring-2 focus-within:ring-primary inline-flex size-11 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-sky-800 text-white shadow-sm" title="Change photo (PNG, JPG or WebP up to 2 MB)">
        <MaterialIcon name="photo_camera" size={16} /><input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Change photo" onChange={(event) => { const file = event.target.files?.[0] ?? null; if (file) onChange(file); event.currentTarget.value = '' }} />
      </label>
      {avatarUrl ? <button type="button" className="inline-flex size-11 items-center justify-center rounded-full bg-white text-slate-500 shadow-sm" aria-label="Remove photo" onClick={() => onChange(null)}><MaterialIcon name="close" size={14} /></button> : null}
    </div>
    {!compact && <div className="min-w-0"><p className="text-sm font-semibold text-slate-900">Profile picture</p><p className="text-xs text-slate-500">PNG, JPG, or WebP · max 2 MB</p></div>}
  </div>
}
