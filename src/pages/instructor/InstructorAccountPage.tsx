import { PASSWORD_PATH } from '../../lib/appNavigation'
import { useEffect, useState, type FormEvent } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { fetchProfile, updateOwnPhone } from '../../lib/api/profile'
import { INSTRUCTOR_PUBLIC_PAGE_PATH, PAYMENT_SETTINGS_PATH, SETTINGS_PATH } from '../../lib/appNavigation'
import { formatAppError } from '../../lib/errors'
import { MaterialIcon, ProfileAvatar } from '../../components/ui'

interface InstructorAccountPageProps {
  onNavigate: (path: string) => void
  onSignOut: () => void
}

export function InstructorAccountPage({ onNavigate, onSignOut }: InstructorAccountPageProps) {
  const { user } = useAuth()
  const { search } = useAppPath()
  const name = user?.fullName ?? 'Coach'
  const editingPhone = new URLSearchParams(search).get('edit') === 'phone'
  const [phone, setPhone] = useState('')
  const [phoneEditor, setPhoneEditor] = useState(editingPhone)
  const [savingPhone, setSavingPhone] = useState(false)
  const [phoneError, setPhoneError] = useState<string | null>(null)

  useEffect(() => {
    if (!user?.id) return
    void fetchProfile(user.id).then((profile) => {
      setPhone(profile?.phone ?? '')
      if (!profile?.phone) setPhoneEditor(true)
    })
  }, [user?.id])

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
    <InstructorShell activeTab="account" onNavigate={onNavigate} instructorName={name} wideContent>
      <div className="mx-auto max-w-4xl px-margin-screen pb-12 pt-4">
        {/* Profile Hero Header */}
        <div className="mb-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm flex flex-col items-stretch gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <ProfileAvatar name={name} size="lg" />
            <div className="min-w-0">
              <h1 className="text-2xl font-bold text-slate-900 truncate">{name}</h1>
              <p className="text-sm font-medium text-slate-500">Instructor Account</p>
            </div>
          </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate(SETTINGS_PATH)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
                >
                  <MaterialIcon name="settings" size={18} />
                  Settings
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(PAYMENT_SETTINGS_PATH)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
                >
                  <MaterialIcon name="payment" size={18} />
                  Payment Methods
                </button>
                <button type="button" onClick={() => onNavigate(INSTRUCTOR_PUBLIC_PAGE_PATH)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-teal-800">
                  <MaterialIcon name="public" size={18} /> Public instructor page
                </button>
              </div>
        </div>

        {/* Desktop 2-Column Grid */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 items-start">
          
          {/* Left Column: Contact & Security */}
          <div className="space-y-6">
            {/* Contact Information Card */}
            <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <MaterialIcon name="badge" size={20} className="text-teal-700" />
                Contact Information
              </h2>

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
                  {phoneError ? <p className="text-xs text-red-600">{phoneError}</p> : null}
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
                <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MaterialIcon name="call" size={18} className="text-teal-700 shrink-0" />
                    <span className="text-sm font-semibold text-slate-900 truncate">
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
            </div>

            {/* Security Section */}
            <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <MaterialIcon name="security" size={20} className="text-teal-700" />
                Security & Authentication
              </h2>

              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 border border-slate-100">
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

                <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 border border-slate-100">
                  <div>
                    <p className="text-xs font-bold text-slate-900">Active Sessions</p>
                    <p className="text-[11px] text-slate-500">Current device logged in</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    Active
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: About Section & Sign Out */}
          <div className="space-y-6">
            {/* About Section */}
            <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm space-y-4">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <MaterialIcon name="info" size={20} className="text-teal-700" />
                About Swim App
              </h2>

              <div className="space-y-2 text-xs text-slate-600">
                <div className="flex items-center justify-between py-1 border-b border-slate-100">
                  <span className="font-medium text-slate-500">Version</span>
                  <span className="font-semibold text-slate-900">{__APP_VERSION__} ({__BUILD_REVISION__})</span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-slate-100">
                  <span className="font-medium text-slate-500">Runtime</span>
                  <span className="font-semibold text-slate-900">PWA / Native Hybrid</span>
                </div>
                <div className="flex items-center justify-between py-1 border-b border-slate-100">
                  <span className="font-medium text-slate-500">Compliance Engine</span>
                  <span className="font-semibold text-teal-700">Daily BUDS & Digital Waivers</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="font-medium text-slate-500">Environment</span>
                  <span className="font-semibold text-slate-900">{import.meta.env.MODE}</span>
                </div>
              </div>
            </div>

            {/* Sign Out Action */}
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
      </div>
    </InstructorShell>
  )
}
