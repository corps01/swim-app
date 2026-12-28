import { PASSWORD_PATH } from '../../lib/appNavigation'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { signInEmail } from '../../lib/api/auth'
import { useAppPath } from '../../hooks/useAppPath'
import { fetchProfile, getProfilePhotoUrl, updateOwnPhone, updateOwnProfilePhoto } from '../../lib/api/profile'
import { SETTINGS_PATH } from '../../lib/appNavigation'
import { formatAppError, parentErrorMessage } from '../../lib/errors'
import { AccountPageFrame } from './AccountPageFrame'
import { MaterialIcon } from '../ui'

const actionClass = 'min-h-11 min-w-20 shrink-0 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-primary hover:bg-sky-50'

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
  const [savedPhone, setSavedPhone] = useState('')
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
    if (!user?.id) return
    setSavingPhone(true)
    setPhoneError(null)
    try {
      await updateOwnPhone(user.id, phone)
      setSavedPhone(phone)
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
      actions={<button type="button" onClick={() => onNavigate(SETTINGS_PATH)} className="inline-flex w-full justify-center min-[440px]:w-auto min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><MaterialIcon name="settings" size={18} />Settings</button>}
    >

      {photoError && <p role="alert" className="mb-4 text-sm text-red-700">{role === 'parent' ? parentErrorMessage(photoError) : photoError}</p>}
      <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-surface px-4 shadow-sm sm:px-6">
        {email && <section className="flex items-center gap-3 py-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-800"><MaterialIcon name="mail" size={20} /></span>
          <div className="min-w-0 flex-1"><h2 className="font-semibold text-primary">Email</h2><p className="break-words text-sm text-slate-600">{email}</p></div>
        </section>}
        <section className="py-5">
            {phoneEditor ? (
              <form className="flex flex-col gap-3" onSubmit={(event) => void savePhone(event)}>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-semibold text-slate-500">Phone number</span>
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3">
                    <MaterialIcon name="call" size={18} className="text-slate-400" />
                    <input
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      disabled={savingPhone}
                      inputMode="tel"
                      placeholder="e.g. +1 (555) 000-0000"
                      className="h-11 min-w-0 flex-1 bg-transparent text-base sm:text-sm text-slate-900 outline-none"
                    />
                  </div>
                </label>
                {phoneError ? <p role="alert" className="text-xs text-red-600">{role === 'parent' ? parentErrorMessage(phoneError) : phoneError}</p> : null}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingPhone}
                    className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-white shadow-xs hover:bg-primary-hover disabled:opacity-50"
                  >
                    {savingPhone ? 'Saving…' : 'Save phone'}
                  </button>
                                      <button
                      type="button"
                      disabled={savingPhone}
                      onClick={() => { setPhone(savedPhone); setPhoneError(null); setPhoneEditor(false) }}
                      className="inline-flex min-h-11 items-center justify-center rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      Cancel
                    </button>
                </div>
              </form>
            ) : (
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-800">
                  <MaterialIcon name="call" size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold text-primary">Phone number</h2>
                  <p className="break-words text-sm text-slate-600">{savedPhone || 'No number added'}</p>
                </div>
                <button type="button" className={actionClass} onClick={() => setPhoneEditor(true)}>
                  {savedPhone ? 'Edit' : 'Add'}
                </button>
              </div>
            )}
        </section>
        <section className="flex items-center gap-3 py-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-800">
            <MaterialIcon name="lock" size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-primary">Password</h2>
            <p className="text-sm text-slate-600">Used to sign in</p>
          </div>
          <button type="button" className={actionClass} onClick={() => onNavigate(PASSWORD_PATH)}>
            Change
          </button>
        </section>
      </div>
      <button type="button" onClick={onSignOut}
        className="mx-auto mt-5 flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-red-700 hover:bg-red-50">
        <MaterialIcon name="logout" size={18} />
        Sign out
      </button>
    </AccountPageFrame>
  )
}
