import { useEffect, useState, type FormEvent } from 'react'
import { AccountPageFrame, AccountSectionHeading } from '../../components/account/AccountPageFrame'
import { ParentShell } from '../../components/navigation/ParentShell'
import { useAuth } from '../../hooks/useAuth'
import { PARENT_ACCOUNT_PATH, PARENT_PAYMENTS_PATH, SETTINGS_PATH, PASSWORD_PATH } from '../../lib/appNavigation'
import { MaterialIcon } from '../../components/ui'
import { fetchProfile, updateOwnPhone } from '../../lib/api/profile'
import { formatAppError } from '../../lib/errors'

interface ParentAccountPageProps {
  onNavigate: (path: string) => void
  onSignOut: () => void
}

export function ParentAccountPage({ onNavigate, onSignOut }: ParentAccountPageProps) {
  const { user } = useAuth()
  const name = user?.fullName ?? 'Parent'
  const [phone, setPhone] = useState('')
  const [phoneEditor, setPhoneEditor] = useState(false)
  const [savingPhone, setSavingPhone] = useState(false)
  const [phoneError, setPhoneError] = useState<string | null>(null)

  useEffect(() => {
    if (!user?.id) return
    void fetchProfile(user.id).then((profile) => {
      setPhone(profile?.phone ?? '')
      if (!profile?.phone) setPhoneEditor(true)
    }).catch((error: unknown) => setPhoneError(formatAppError(error)))
  }, [user?.id])

  async function savePhone(event: FormEvent) {
    event.preventDefault()
    if (!user?.id) return
    setSavingPhone(true)
    setPhoneError(null)
    try {
      await updateOwnPhone(user.id, phone)
      setPhoneEditor(false)
    } catch (error) {
      setPhoneError(formatAppError(error))
    } finally {
      setSavingPhone(false)
    }
  }

  return (
    <ParentShell activePath={PARENT_ACCOUNT_PATH} onNavigate={onNavigate}>
      <AccountPageFrame
        name={name}
        roleLabel="Parent account"
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate(PARENT_PAYMENTS_PATH)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2 text-sm font-semibold text-teal-800 shadow-xs hover:bg-teal-100"
            >
              <MaterialIcon name="payments" size={18} />
              Payment center
            </button>
            <button
              type="button"
              onClick={() => onNavigate(SETTINGS_PATH)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
            >
              <MaterialIcon name="settings" size={18} />
              Settings
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
          <div className="space-y-6">
            <section className="space-y-4 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
              <AccountSectionHeading icon="family_restroom">Family account</AccountSectionHeading>
              <p className="text-sm leading-relaxed text-slate-600">
                Manage student profiles, courses, and daily check-ins from their tabs.
              </p>
            </section>

            <section className="space-y-4 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
              <AccountSectionHeading icon="badge">Contact Information</AccountSectionHeading>
              {phoneEditor ? (
                <form className="flex flex-col gap-3" onSubmit={(event) => void savePhone(event)}>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-slate-500">Phone Number</span>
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
                  {phoneError ? <p role="alert" className="text-xs text-red-600">{phoneError}</p> : null}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={savingPhone}
                      className="inline-flex h-9 items-center justify-center rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white shadow-xs hover:bg-teal-800 disabled:opacity-50"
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
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <MaterialIcon name="call" size={18} className="shrink-0 text-teal-700" />
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {phone || 'No phone number added'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="text-xs font-bold text-teal-700 hover:text-teal-800"
                    onClick={() => setPhoneEditor(true)}
                  >
                    Edit
                  </button>
                </div>
              )}
            </section>

            <section className="space-y-4 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
              <AccountSectionHeading icon="security">Security &amp; Authentication</AccountSectionHeading>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Account Password</p>
                    <p className="text-[11px] text-slate-500">Managed via auth provider</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(PASSWORD_PATH)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-teal-800 hover:bg-slate-50"
                  >
                    <MaterialIcon name="lock_reset" size={16} />
                    Change
                  </button>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Active Sessions</p>
                    <p className="text-[11px] text-slate-500">Current device logged in</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    Active
                  </span>
                </div>
              </div>
            </section>
          </div>

          <div className="space-y-6">
            <section className="space-y-4 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
              <AccountSectionHeading icon="info">About</AccountSectionHeading>
              <p className="text-sm leading-relaxed text-slate-600">
                Today is for the daily check-in. Student profiles hold schedules, enrollment, and photos.
              </p>
            </section>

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
    </ParentShell>
  )
}
