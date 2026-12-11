import { PASSWORD_PATH } from '../../lib/appNavigation'
import { useEffect, useState, type FormEvent } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { fetchProfile, getProfilePhotoUrl, updateOwnPhone, updateOwnProfilePhoto } from '../../lib/api/profile'
import { SETTINGS_PATH } from '../../lib/appNavigation'
import { formatAppError } from '../../lib/errors'
import { AccountPageFrame } from '../../components/account/AccountPageFrame'
import { MaterialIcon } from '../../components/ui'

interface InstructorAccountPageProps {
  onNavigate: (path: string) => void
  onSignOut: () => void
}

export function InstructorAccountPage({ onNavigate, onSignOut }: InstructorAccountPageProps) {
  const { user } = useAuth()
  const { search } = useAppPath()
  const name = user?.fullName ?? 'Instructor'
  const editingPhone = new URLSearchParams(search).get('edit') === 'phone'
  const [phone, setPhone] = useState('')
  const [phoneEditor, setPhoneEditor] = useState(editingPhone)
  const [savingPhone, setSavingPhone] = useState(false)
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!user?.id) return
    void fetchProfile(user.id).then(async (profile) => {
      setPhone(profile?.phone ?? '')
      setAvatarUrl(await getProfilePhotoUrl(profile?.avatar_path ?? null))
      if (!profile?.phone) setPhoneEditor(true)
    })
  }, [user?.id])

  async function changeAvatar(file: File | null) {
    if (!user?.id) return
    try { const path = await updateOwnProfilePhoto(user.id, file); setAvatarUrl(await getProfilePhotoUrl(path)) } catch (error) { setPhoneError(formatAppError(error)) }
  }

  async function savePhone(event: FormEvent) {
    event.preventDefault()
    if (!user?.id) return
    setSavingPhone(true)
    setPhoneError(null)
    try {
      await updateOwnPhone(user.id, phone)
      setPhoneEditor(false)
    } catch (err) {
      setPhoneError(formatAppError(err))
    } finally {
      setSavingPhone(false)
    }
  }

  return (
    <InstructorShell activeTab="account" onNavigate={onNavigate} instructorName={name}>
      <AccountPageFrame
        name={name}
        roleLabel="Instructor account"
        avatarUrl={avatarUrl}
        onAvatarChange={changeAvatar}
        actions={<button type="button" onClick={() => onNavigate(SETTINGS_PATH)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><MaterialIcon name="settings" size={18} />Settings</button>}
      >

        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
          <div>
            <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <MaterialIcon name="badge" size={20} className="text-sky-800" />
                Contact information
              </h2>

              {phoneEditor ? (
                <form className="flex flex-col gap-3" onSubmit={(event) => void savePhone(event)}>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-slate-500">Phone number</span>
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3">
                      <MaterialIcon name="call" size={18} className="text-slate-400" />
                      <input
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        inputMode="tel"
                        placeholder="e.g. +1 (555) 000-0000"
                        className="h-10 min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none"
                      />
                    </div>
                  </label>
                  {phoneError ? <p className="text-xs text-red-600">{phoneError}</p> : null}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={savingPhone}
                      className="inline-flex h-9 items-center justify-center rounded-lg bg-sky-800 px-4 text-sm font-semibold text-white shadow-xs hover:bg-sky-800 disabled:opacity-50"
                    >
                      {savingPhone ? 'Saving…' : 'Save phone'}
                    </button>
                    {phone ? (
                      <button
                        type="button"
                        onClick={() => setPhoneEditor(false)}
                        className="inline-flex h-9 items-center justify-center rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                    ) : null}
                  </div>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MaterialIcon name="call" size={18} className="text-sky-800 shrink-0" />
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {phone || 'No phone number added'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="text-xs font-bold text-sky-800 hover:text-sky-800"
                    onClick={() => setPhoneEditor(true)}
                  >
                    Edit
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <MaterialIcon name="security" size={20} className="text-sky-800" />
                Sign-in & security
              </h2>

              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Password</p>
                    <p className="text-[11px] text-slate-500">Change your sign-in password</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(PASSWORD_PATH)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-sky-800 hover:bg-slate-50"
                  >
                    <MaterialIcon name="lock_reset" size={16} />
                    Change
                  </button>
                </div>

              </div>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 text-sm font-semibold text-red-700 shadow-xs hover:bg-red-100"
            >
              <MaterialIcon name="logout" size={18} />
              Sign out of account
            </button>
          </div>
        </div>
      </AccountPageFrame>
    </InstructorShell>
  )
}
