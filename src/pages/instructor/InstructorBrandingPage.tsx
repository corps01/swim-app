import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { useEffect, useState, type FormEvent } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { AlertMessage, Button, Input, MaterialIcon } from '../../components/ui'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { fetchInstructorBranding, saveInstructorBranding, uploadInstructorLogo } from '../../lib/api/branding'
import { BUSINESS_SETTINGS_PATH } from '../../lib/appNavigation'
import { formatAppError } from '../../lib/errors'
import { useBranding } from '../../contexts/BrandingContext'
import type { InstructorBranding } from '../../types/branding'

export function InstructorBrandingPage() {
  const { user } = useAuth()
  const { navigate, goBack } = useAppPath()
  const { refreshBranding } = useBranding()
  const [branding, setBranding] = useState<InstructorBranding | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)

  const [loadAttempt, setLoadAttempt] = useState(0)

  useEffect(() => {
    if (!user?.id) return
    void fetchInstructorBranding(user.id, user.fullName).then(setBranding).catch((err) => setError(formatAppError(err)))
  }, [user?.fullName, user?.id, loadAttempt])

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!user?.id || !branding) return
    setSaving(true)
    setError(null)
    setNotice('')
    try {
      const saved = await saveInstructorBranding({
        instructorId: user.id,
        businessName: branding.businessName,
        studentTermSingular: branding.studentTermSingular,
        studentTermPlural: branding.studentTermPlural,
        logoPath: branding.logoPath,
      })
      setBranding(saved)
      await refreshBranding()
      setNotice('Branding saved.')
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setSaving(false)
    }
  }

  async function chooseLogo(file: File | undefined) {
    if (!user?.id || !file) return
    setSaving(true)
    setError(null)
    setNotice('')
    try {
      const saved = await uploadInstructorLogo(user.id, file)
      setBranding((current) => current ? { ...current, ...saved } : saved)
      await refreshBranding()
      setNotice('Logo uploaded.')
    } catch (err) {
      setError(formatAppError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <InstructorShell
      activeTab="account"
      onNavigate={navigate}
      instructorName={user?.fullName ?? 'Instructor'}
      screenTitle="Branding"
      onBack={() => goBack(BUSINESS_SETTINGS_PATH)}
    >
      <div className="flex flex-col gap-4 px-margin-screen pb-10 pt-5">
        {error ? <AlertMessage>{error}</AlertMessage> : null}
        {!branding && error ? <Button type="button" variant="secondary" className="self-start" onClick={() => { setError(null); setLoadAttempt(value => value + 1) }}>Retry</Button> : !branding ? <SkeletonRows count={3} label="Loading branding…" /> : (
          <form onSubmit={(event) => void save(event)} className="flex flex-col gap-4">
            <section className="flex flex-col gap-4 rounded-2xl border border-slate-100 bg-white p-4 sm:p-5 shadow-sm">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Business identity</h2>
                <p className="mt-1 text-sm text-slate-600">This identity replaces Deep Goal after an instructor or parent signs in.</p>
              </div>
              <Input
                label="Business name"
                value={branding.businessName}
                maxLength={120}
                onChange={(event) => setBranding({ ...branding, businessName: event.target.value })}
              />
              <div className="flex flex-col gap-2 text-sm font-semibold text-slate-900">
                <span>Logo</span>
                <div className="flex items-center gap-3">
                  <div className="flex size-14 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-sky-800">
                    {branding.logoUrl ? <img src={branding.logoUrl} alt="Current business logo" className="size-full object-contain" /> : <MaterialIcon name="business" size={28} />}
                  </div>
                  <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-4 text-primary focus-within:ring-2 focus-within:ring-primary">
                    <MaterialIcon name="upload" size={18} />{saving ? 'Working…' : branding.logoUrl ? 'Replace logo' : 'Upload logo'}
                    <input type="file" className="sr-only" disabled={saving} accept="image/png,image/jpeg,image/webp" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void chooseLogo(file) }} />
                  </label>
                </div>
                <span className="text-xs font-normal text-slate-500">PNG, JPG or WebP up to 2 MB.</span>
              </div>
            </section>
            <section className="flex flex-col gap-4 rounded-2xl border border-slate-100 bg-white p-4 sm:p-5 shadow-sm">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Student terminology</h2>
                <p className="mt-1 text-sm text-slate-600">Use the terms your organization uses in navigation, screens and PDFs.</p>
              </div>
              <Input label="Singular" maxLength={40} value={branding.studentTermSingular} onChange={(event) => setBranding({ ...branding, studentTermSingular: event.target.value })} />
              <Input label="Plural" maxLength={40} value={branding.studentTermPlural} onChange={(event) => setBranding({ ...branding, studentTermPlural: event.target.value })} />
            </section>
            {notice ? <p role="status" className="text-sm text-sky-800">{notice}</p> : null}
            <Button type="submit" disabled={saving} className="rounded-lg bg-primary hover:bg-primary-hover text-white">{saving ? 'Saving…' : 'Save branding'}</Button>
          </form>
        )}
      </div>
    </InstructorShell>
  )
}
