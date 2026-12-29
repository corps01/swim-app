import { PASSWORD_PATH, SETTINGS_PATH } from '../../lib/appNavigation'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { signInEmail } from '../../lib/api/auth'
import { useAppPath } from '../../hooks/useAppPath'
import { fetchProfile, getProfilePhotoUrl, updateOwnPhone, updateOwnProfilePhoto } from '../../lib/api/profile'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { AccountPageFrame } from './AccountPageFrame'
import { AlertMessage, Button, Input, MaterialIcon } from '../ui'

export interface AccountPageProps {
  onNavigate: (path: string) => void
  onSignOut: () => void
}

export function AccountDetails({ role, onNavigate, onSignOut }: AccountPageProps & { role: 'parent' | 'instructor' }) {
  const { user } = useAuth()
  const { search } = useAppPath()
  const name = user?.fullName ?? (role === 'parent' ? 'Parent' : 'Instructor')
  const [email, setEmail] = useState<string | null>(null)
  useEffect(() => { void signInEmail().then(setEmail).catch(() => setEmail(null)) }, [user?.id])
  const editingPhone = new URLSearchParams(search).get('edit') === 'phone'
  const [phone, setPhone] = useState('')
  const [savedPhone, setSavedPhone] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [phoneEditor, setPhoneEditor] = useState(editingPhone)
  const [savingPhone, setSavingPhone] = useState(false)
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!user?.id) return
    void fetchProfile(user.id).then(async (profile) => {
      setSavedPhone(profile?.phone ?? '')
      setPhone(profile?.phone ?? '')
      setAvatarUrl(await getProfilePhotoUrl(profile?.avatar_path ?? null))
    }).catch((error: unknown) => setPhotoError(formatAppError(error)))
  }, [user?.id])

  async function changeAvatar(file: File | null) {
    if (!user?.id) return
    setPhotoError(null)
    try { const path = await updateOwnProfilePhoto(user.id, file); setAvatarUrl(await getProfilePhotoUrl(path)) } catch (error) { setPhotoError(formatAppError(error)) }
  }

  async function savePhone(event: FormEvent) {
    event.preventDefault()
    if (!user?.id || savingPhone) return
    setSavingPhone(true)
    setPhoneError(null)
    try {
      const profile = await updateOwnPhone(user.id, phone)
      const updatedPhone = profile.phone ?? ''
      setPhone(updatedPhone)
      setSavedPhone(updatedPhone)
      setPhoneEditor(false)
    } catch (err) {
      setPhoneError(formatAppError(err))
    } finally {
      setSavingPhone(false)
    }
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
      {photoError && <AlertMessage className="mb-4">{role === 'parent' ? parentErrorMessage(photoError) : photoError}</AlertMessage>}
      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-surface px-4 shadow-sm sm:px-6">
        {email && <section className="flex items-center gap-3 py-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-800"><MaterialIcon name="mail" size={20} /></span>
          <div className="min-w-0 flex-1"><h2 className="font-semibold text-primary">Email</h2><p className="break-words text-sm text-slate-600">{email}</p></div>
        </section>}
        <section className="py-5">
          {phoneEditor ? (
            <form className="flex flex-col gap-3" onSubmit={(event) => void savePhone(event)}>
              <Input
                label="Phone number"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                disabled={savingPhone}
                placeholder="e.g. +1 (555) 000-0000"
                error={phoneError ? (role === 'parent' ? parentErrorMessage(phoneError) : phoneError) : undefined}
                leadingIcon={<MaterialIcon name="call" size={18} />}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" size="sm" disabled={savingPhone}>
                  {savingPhone ? 'Saving…' : 'Save phone'}
                </Button>
                <Button variant="secondary" size="sm" disabled={savingPhone}
                  onClick={() => { setPhone(savedPhone ?? ''); setPhoneError(null); setPhoneEditor(false) }}>
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-800">
                <MaterialIcon name="call" size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold text-primary">Phone number</h2>
                <p className="break-words text-sm text-slate-600">{savedPhone ?? (photoError ? 'Couldn’t load your number' : 'Loading…')}{savedPhone === '' && 'No number added'}</p>
              </div>
              <Button variant="secondary" size="sm" className="shrink-0" disabled={savedPhone === null}
                aria-label={savedPhone !== '' ? 'Edit phone number' : 'Add phone number'} onClick={() => setPhoneEditor(true)}>
                {savedPhone !== '' ? 'Edit' : 'Add'}
              </Button>
            </div>
          )}
        </section>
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
