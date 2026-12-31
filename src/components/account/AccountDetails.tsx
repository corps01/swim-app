import { PASSWORD_PATH, SETTINGS_PATH } from '../../lib/appNavigation'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { signInEmail } from '../../lib/api/auth'
import { useAppPath } from '../../hooks/useAppPath'
import { fetchProfile, getProfilePhotoUrl, updateOwnName, updateOwnPhone, updateOwnProfilePhoto } from '../../lib/api/profile'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { AccountPageFrame } from './AccountPageFrame'
import { AlertMessage, Button, Input, MaterialIcon } from '../ui'

export interface AccountPageProps {
  onNavigate: (path: string) => void
  onSignOut: () => void
}

/** One saved detail with its own editor. */
function EditableDetail({ label, icon, value, unavailable, note, startOpen = false, saveLabel, placeholder, type, autoComplete, maxLength, errorText, onSave }: {
  label: string
  icon: string
  /** Null until it is loaded. */
  value: string | null
  unavailable: string
  note: string
  startOpen?: boolean
  saveLabel: string
  placeholder?: string
  type?: string
  autoComplete: string
  maxLength?: number
  errorText: (message: string) => string
  onSave: (value: string) => Promise<void>
}) {
  const [open, setOpen] = useState(startOpen)
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const close = () => { setOpen(false); setDraft(null); setError(null) }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      await onSave(draft ?? value ?? '')
      close()
    } catch (err) {
      setError(errorText(formatAppError(err)))
    } finally {
      setSaving(false)
    }
  }

  return <section className="py-5">
    {open ? (
      <form className="flex flex-col gap-3" onSubmit={(event) => void save(event)}>
        <Input label={label} type={type} autoComplete={autoComplete} maxLength={maxLength} value={draft ?? value ?? ''}
          onChange={(event) => setDraft(event.target.value)} disabled={saving} placeholder={placeholder}
          error={error ?? undefined} leadingIcon={<MaterialIcon name={icon} size={18} />} />
        <p className="text-sm text-slate-600">{note}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" disabled={saving || value === null}>{saving ? 'Saving…' : saveLabel}</Button>
          <Button variant="secondary" size="sm" disabled={saving} onClick={close}>Cancel</Button>
        </div>
      </form>
    ) : (
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-800"><MaterialIcon name={icon} size={20} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-primary">{label}</h2>
          <p className="break-words text-sm text-slate-600">{value === null ? unavailable : value || 'Not added'}</p>
          <p className="text-sm text-slate-600">{note}</p>
        </div>
        <Button variant="secondary" size="sm" className="shrink-0" disabled={value === null}
          aria-label={`${value === '' ? 'Add' : 'Edit'} ${label.toLowerCase()}`} onClick={() => setOpen(true)}>
          {value === '' ? 'Add' : 'Edit'}
        </Button>
      </div>
    )}
  </section>
}

export function AccountDetails({ role, onNavigate, onSignOut }: AccountPageProps & { role: 'parent' | 'instructor' }) {
  const { user, refresh } = useAuth()
  const { search } = useAppPath()
  const name = user?.fullName ?? (role === 'parent' ? 'Parent' : 'Instructor')
  const [email, setEmail] = useState<string | null>(null)
  useEffect(() => { void signInEmail().then(setEmail).catch(() => setEmail(null)) }, [user?.id])
  const editingPhone = new URLSearchParams(search).get('edit') === 'phone'
  const [savedPhone, setSavedPhone] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!user?.id) return
    void fetchProfile(user.id).then(async (profile) => {
      setSavedPhone(profile?.phone ?? '')
      setAvatarUrl(await getProfilePhotoUrl(profile?.avatar_path ?? null))
    }).catch((error: unknown) => setPhotoError(formatAppError(error)))
  }, [user?.id])

  async function changeAvatar(file: File | null) {
    if (!user?.id) return
    setPhotoError(null)
    try { const path = await updateOwnProfilePhoto(user.id, file); setAvatarUrl(await getProfilePhotoUrl(path)) } catch (error) { setPhotoError(formatAppError(error)) }
  }

  const errorText = (message: string) => role === 'parent' ? parentErrorMessage(message) : message
  async function savePhone(phone: string) {
    if (user?.id) setSavedPhone((await updateOwnPhone(user.id, phone)).phone ?? '')
  }
  async function saveName(next: string) {
    if (!user?.id) return
    await updateOwnName(user.id, next)
    // The header, menu and this page all read the name from the signed-in account.
    await refresh()
  }

  return (
    <AccountPageFrame compact
      name={name}
      roleLabel={role === 'parent' ? 'Parent account' : 'Instructor account'}
      avatarUrl={avatarUrl}
      onAvatarChange={changeAvatar}
      actions={
        <Button variant="secondary" size="sm" onClick={() => onNavigate(SETTINGS_PATH)}
          className="w-full min-[440px]:w-auto" leadingIcon={<MaterialIcon name="settings" size={18} />}>
          Settings
        </Button>
      }
    >
      {photoError && <AlertMessage className="mb-4">{errorText(photoError)}</AlertMessage>}
      <div className="divide-y divide-slate-100">
        <EditableDetail label="Name" icon="person" value={user?.fullName ?? null} unavailable="Loading…" autoComplete="name" maxLength={100} saveLabel="Save name"
          note={role === 'parent' ? 'Your instructors see this name.' : 'Families see this name.'} errorText={errorText} onSave={saveName} />
        {email && <section className="flex items-center gap-3 py-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-800"><MaterialIcon name="mail" size={20} /></span>
          <div className="min-w-0 flex-1"><h2 className="font-semibold text-primary">Email</h2><p className="break-words text-sm text-slate-600">{email}</p><p className="text-sm text-slate-600">Your email can’t be changed here yet.</p></div>
        </section>}
        <EditableDetail label="Phone number" icon="call" value={savedPhone} unavailable={photoError ? 'Couldn’t load your number' : 'Loading…'} startOpen={editingPhone}
          type="tel" autoComplete="tel" placeholder="e.g. +1 (555) 000-0000" saveLabel="Save phone"
          note={role === 'parent' ? 'Your instructors can see this number.' : 'Not shown to families in the app.'} errorText={errorText} onSave={savePhone} />
        <section className="flex items-center gap-3 py-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-800">
            <MaterialIcon name="lock" size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-primary">Password</h2>
          </div>
          <Button variant="secondary" size="sm" className="shrink-0" aria-label="Change password" onClick={() => onNavigate(PASSWORD_PATH)}>
            Change
          </Button>
        </section>
      </div>
      <Button variant="ghost" size="sm" onClick={onSignOut} leadingIcon={<MaterialIcon name="logout" size={18} />}
        className="mx-auto mt-5 flex text-red-700 hover:bg-red-50">
        Sign out
      </Button>
    </AccountPageFrame>
  )
}
