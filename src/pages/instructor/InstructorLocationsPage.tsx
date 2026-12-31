import { useCallback, useEffect, useState } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { DiscardChangesPrompt } from '../../components/instructor/DiscardChangesPrompt'
import { LocationForm } from '../../components/instructor/LocationForm'
import { AlertMessage, Button, EmptyState, MaterialIcon, SectionCard } from '../../components/ui'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { INSTRUCTOR_LOCATIONS_PATH, TEACHING_SETTINGS_PATH } from '../../lib/appNavigation'
import { deleteInstructorLocation, fetchInstructorLocations, removeInstructorLocationPhoto, type InstructorLocation } from '../../lib/api/instructorLocations'
import { placeLabel } from '../../lib/directions'
import { formatAppError } from '../../lib/errors'
import { scheduleRequest } from '../../lib/scheduleRequest'

export function InstructorLocationsPage() {
  const { user } = useAuth()
  const { search, navigate, goBack } = useAppPath()
  const params = new URLSearchParams(search)
  const returnTo = params.get('returnTo')
  const editing = params.get('edit') ?? (returnTo ? 'new' : null)
  const [locations, setLocations] = useState<InstructorLocation[] | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [removing, setRemoving] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false), [leave, setLeave] = useState<{ proceed: () => void }>()
  const guard = (proceed: () => void) => { if (dirty) setLeave({ proceed }); else proceed() }

  const ownerId = user?.id
  const load = useCallback(async () => {
    if (!ownerId) return
    try { setLocations(await fetchInstructorLocations(ownerId)); setError('') } catch (err) { setError(formatAppError(err)) }
  }, [ownerId])
  useEffect(() => scheduleRequest(load), [load])

  const selected = locations?.find(location => location.id === editing)
  const close = () => goBack(returnTo ?? INSTRUCTOR_LOCATIONS_PATH)
  function open(id: string) { setNotice(''); setRemoving(null); navigate(`${INSTRUCTOR_LOCATIONS_PATH}?edit=${id}`) }

  function saved(location: InstructorLocation) {
    if (returnTo) {
      const draft = window.history.state as { courseDraft?: Record<string, unknown> } | null
      navigate(returnTo)
      window.history.replaceState({ ...(window.history.state ?? {}), courseDraft: { ...draft?.courseDraft, selectedLocationId: location.id } }, '', window.location.href)
      return
    }
    setNotice(`${location.name} saved.`)
    close()
    void load()
  }

  async function remove(location: InstructorLocation) {
    if (!ownerId || busy) return
    setBusy(true)
    try {
      await deleteInstructorLocation(location.id, ownerId)
      if (location.photo_path) await removeInstructorLocationPhoto(location.photo_path).catch(() => {})
      setNotice(`${location.name} removed.`)
      setRemoving(null)
      await load()
    } catch (err) { setError(formatAppError(err)) } finally { setBusy(false) }
  }

  return <InstructorShell activeTab="account" instructorName={user?.fullName ?? 'Instructor'} onNavigate={navigate} confirmNavigation={guard} screenTitle="Locations"
    onBack={() => editing ? guard(close) : goBack(TEACHING_SETTINGS_PATH)}>
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-margin-screen pb-10 pt-5">
      {leave && <DiscardChangesPrompt description="This location has not been saved." onKeep={() => setLeave(undefined)} onDiscard={() => { setLeave(undefined); setDirty(false); leave.proceed() }} />}
      {error && <div className="flex flex-col items-start gap-3"><AlertMessage>{error}</AlertMessage><Button variant="secondary" onClick={() => void load()}>Retry</Button></div>}
      {editing === 'new' && ownerId ? <LocationForm key="new" instructorId={ownerId} onSaved={saved} onCancel={() => guard(close)} onDirty={setDirty} />
        : !locations ? !error && <SkeletonRows count={3} label="Loading saved locations" />
        : editing && ownerId ? selected ? <LocationForm key={selected.id} instructorId={ownerId} location={selected} onSaved={saved} onCancel={() => guard(close)} onDirty={setDirty} />
          : <EmptyState icon="location_off" title="Location not found" action={<Button onClick={() => navigate(INSTRUCTOR_LOCATIONS_PATH)}>All locations</Button>} />
        : <>
          {notice && <p role="status" className="rounded-xl bg-slate-100 px-4 py-3 text-sm font-medium">{notice}</p>}
          {!locations.length ? <EmptyState icon="location_on" title="No saved locations" action={<Button onClick={() => open('new')}>Add location</Button>} />
            : <SectionCard title="Saved locations" count={locations.length} action={<Button size="sm" onClick={() => open('new')}>Add location</Button>}>
              <ul className="flat-list">{locations.map(location => <li key={location.id} className="grid min-w-0 gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                  <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-slate-600">
                    {location.photo_url ? <img src={location.photo_url} alt="" className="size-full object-cover" /> : <MaterialIcon name="location_on" size={22} />}</span>
                  <div className="min-w-0 flex-1 basis-48 break-words"><h3 className="font-semibold text-slate-900">{location.name}</h3>
                    <p className="text-sm text-slate-600">{placeLabel(location.address, location.city) || 'No address'}</p>
                    <p className="text-xs text-slate-600">{location.is_public ? 'On public pages' : 'Enrolled families only'}</p></div>
                  <div className="flex gap-1"><Button size="sm" variant="secondary" aria-label={`Edit ${location.name}`} onClick={() => open(location.id)}>Edit</Button>
                    <Button size="sm" variant="ghost" aria-label={`Remove ${location.name}`} disabled={busy} onClick={() => setRemoving(location.id)}>Remove</Button></div>
                </div>
                {removing === location.id && <div role="group" aria-label={`Confirm removing ${location.name}`} className="rounded-xl bg-slate-100 p-3">
                  <p className="text-sm">Remove {location.name} and its entry details? Courses keep the name only.</p>
                  <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="secondary" disabled={busy} onClick={() => setRemoving(null)}>Keep location</Button>
                    <Button size="sm" className="bg-error text-on-error hover:bg-error/90" disabled={busy} onClick={() => void remove(location)}>{busy ? 'Removing…' : 'Remove location'}</Button></div>
                </div>}
              </li>)}</ul>
            </SectionCard>}
        </>}
    </div>
  </InstructorShell>
}
