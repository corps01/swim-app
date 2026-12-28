import { scheduleRequest } from '../../lib/scheduleRequest'
import { SkeletonRows } from '../../components/ui/LoadingSkeleton'
import { useCallback, useEffect, useState } from 'react'
import { InstructorShell } from '../../components/navigation/InstructorShell'
import { AlertMessage, Button, Card, EmptyState, Input, MaterialIcon } from '../../components/ui'
import { useAuth } from '../../hooks/useAuth'
import { useAppPath } from '../../hooks/useAppPath'
import { TEACHING_SETTINGS_PATH } from '../../lib/appNavigation'
import { deleteInstructorLocation, fetchInstructorLocations, removeInstructorLocationPhoto, saveInstructorLocation, uploadInstructorLocationPhoto, type InstructorLocation } from '../../lib/api/instructorLocations'
import { formatAppError } from '../../lib/errors'
import { ReferenceMap, type MapCoordinates } from '../../components/maps/ReferenceMap'

const geocodeCache = new Map<string, Promise<MapCoordinates | null>>()
let geocodeQueue = Promise.resolve()
let nextGeocodeAt = 0

function queueGeocode<T>(request: () => Promise<T>): Promise<T> {
  const next = geocodeQueue.then(async () => {
    const wait = Math.max(0, nextGeocodeAt - Date.now())
    if (wait) await new Promise(resolve => window.setTimeout(resolve, wait))
    nextGeocodeAt = Date.now() + 1100
    return request()
  })
  geocodeQueue = next.then(() => undefined, () => undefined)
  return next
}

async function geocodeAddress(address: string): Promise<MapCoordinates | null> {
  const key = address.trim().toLowerCase()
  const cached = geocodeCache.get(key)
  if (cached) return cached

  const request = queueGeocode(async () => {
    const params = new URLSearchParams({ format: 'json', limit: '1', q: address.trim() })
    const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`)
    if (!response.ok) throw new Error('Address lookup is temporarily unavailable.')
    const results = await response.json() as Array<{ lat: string; lon: string }>
    const result = results[0]
    return result ? { lat: Number(result.lat), lng: Number(result.lon) } : null
  })
  geocodeCache.set(key, request)
  try {
    return await request
  } catch (err) {
    geocodeCache.delete(key)
    throw err
  }
}

export function InstructorLocationsPage() {
  const { user } = useAuth()
  const { navigate, goBack } = useAppPath()
  const returnTo = new URLSearchParams(window.location.search).get('returnTo')
  const [loadingLocations, setLoadingLocations] = useState(true)
  const [locations, setLocations] = useState<InstructorLocation[]>([])
  const [editing, setEditing] = useState<InstructorLocation | null>(null)
  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [notes, setNotes] = useState('')
  const [photoPath, setPhotoPath] = useState<string | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [photoFile, storePhotoFile] = useState<File | null>(null)
  const [clearPhoto, setClearPhoto] = useState(false)
  const [coordinates, setCoordinates] = useState<MapCoordinates | null>(null)
  const [locatedAddress, setLocatedAddress] = useState('')
  const [locating, setLocating] = useState(false)
  const [addressFeedback, setAddressFeedback] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState<string | null>(null)

  function setPhotoFile(file: File | null) {
    storePhotoFile(file)
    setSelectedPhotoUrl(file ? URL.createObjectURL(file) : null)
  }
  useEffect(() => () => {
    if (selectedPhotoUrl) URL.revokeObjectURL(selectedPhotoUrl)
  }, [selectedPhotoUrl])

  const ownerId = user?.id
  const readLocations = useCallback(async () => {
    if (!ownerId) return
    try { setLocations(await fetchInstructorLocations(ownerId)) }
    catch (err) { setError(formatAppError(err)) }
    finally { setLoadingLocations(false) }
  }, [ownerId])
  async function load() {
    setLoadingLocations(true)
    await readLocations()
  }
  useEffect(() => scheduleRequest(readLocations), [readLocations])
  function start(location?: InstructorLocation) { setEditing(location ?? null); setName(location?.name ?? ''); setAddress(location?.address ?? ''); setNotes(location?.notes ?? ''); setCoordinates(location?.lat != null && location?.lng != null ? { lat: location.lat, lng: location.lng } : null); setLocatedAddress(location?.address ?? ''); setPhotoPath(location?.photo_path ?? null); setPhotoUrl(location?.photo_url ?? null); setPhotoFile(null); setClearPhoto(false); setAddressFeedback(''); setError('') }
  async function locateAddress() {
    const query = address.trim()
    if (!query || locating || query.toLowerCase() === locatedAddress.trim().toLowerCase()) return
    setLocating(true)
    setAddressFeedback('Looking up address…')
    try {
      const result = await geocodeAddress(query)
      if (!result) {
        setCoordinates(null)
        setAddressFeedback('Address not found. Try adding a city or postal code.')
      } else {
        setCoordinates(result)
        setLocatedAddress(query)
        setAddressFeedback('Location found.')
      }
    } catch (err) {
      setAddressFeedback(formatAppError(err))
    } finally {
      setLocating(false)
    }
  }
  async function save() {
    if (!user?.id || !name.trim() || busy) return
    setBusy(true); setError('')
    try {
      const id = editing?.id ?? crypto.randomUUID()
      let nextPath = clearPhoto ? null : photoPath
      if (photoFile) nextPath = await uploadInstructorLocationPhoto(user.id, id, photoFile)
      const saved = await saveInstructorLocation({ id: editing?.id ?? id, instructor_id: user.id, name, address, notes, lat: coordinates?.lat ?? null, lng: coordinates?.lng ?? null, photo_path: nextPath })
      if (clearPhoto && photoPath) await removeInstructorLocationPhoto(photoPath)
      if (returnTo && !editing) {
        const draft = window.history.state as { courseDraft?: Record<string, unknown> } | null
        navigate(returnTo)
        window.history.replaceState({ ...(window.history.state ?? {}), courseDraft: { ...draft?.courseDraft, selectedLocationId: saved.id } }, '', window.location.href)
        return
      }
      start(); await load()
    } catch (err) { setError(formatAppError(err)) } finally { setBusy(false) }
  }
  async function remove(location: InstructorLocation) {
    if (!user?.id || busy) return
    setBusy(true); setError('')
    try { await deleteInstructorLocation(location.id, user.id); if (editing?.id === location.id) start(); await load() } catch (err) { setError(formatAppError(err)) } finally { setBusy(false) }
  }
  return <InstructorShell activeTab="account" instructorName={user?.fullName ?? 'Instructor'} onNavigate={navigate} screenTitle="Locations" onBack={() => returnTo ? goBack(returnTo) : goBack(TEACHING_SETTINGS_PATH)}>
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-margin-screen pb-10 pt-5">
      <div className="max-w-3xl"><h2 className="text-xl font-bold text-on-surface">Your locations</h2><p className="mt-1 text-sm text-on-surface-variant">Create reusable places for your Courses. Add access notes and a photo to help families find the right location.</p></div>
      {error ? <AlertMessage>{error}</AlertMessage> : null}
      <section aria-label={editing ? 'Edit location' : 'Add location'} className="min-w-0">
      <Card variant="outline" className="gap-4 p-4 sm:p-5">
        <div><h2 className="text-lg font-bold">{editing ? 'Edit location' : 'Add location'}</h2><p className="mt-1 text-sm text-on-surface-variant">Set the address, map pin, and details for this place.</p></div>
        <Input id="location-name" label="Location name" placeholder="Main location" required value={name} onChange={e => setName(e.target.value)} />
        <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1"><Input label="Address" placeholder="Street, city, state" value={address} onChange={e => { setAddress(e.target.value); setAddressFeedback('') }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void locateAddress() } }} onBlur={() => void locateAddress()} /></div>
          <Button className="w-full sm:w-auto" variant="secondary" disabled={!address.trim() || locating} onClick={() => void locateAddress()}>{locating ? 'Locating…' : 'Locate'}</Button>
        </div>
        {addressFeedback ? <p role="status" className="text-sm text-on-surface-variant">{addressFeedback}</p> : null}
        <ReferenceMap mode="picker" value={coordinates} onChange={setCoordinates} readOnly headerLabel="Location reference" activeLocation={coordinates ? { ...coordinates, imageUrl: selectedPhotoUrl ?? (clearPhoto ? null : photoUrl), label: name } : null} />
        {coordinates ? <p className="text-xs text-on-surface-variant">{coordinates.lat.toFixed(5)}, {coordinates.lng.toFixed(5)}</p> : null}
        {coordinates ? <a className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-primary" href={`https://www.google.com/maps/dir/?api=1&destination=${coordinates.lat},${coordinates.lng}`} target="_blank" rel="noopener noreferrer">Open directions in Google Maps</a> : null}
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-on-surface">Access notes<textarea rows={3} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Parking, entry instructions, or access notes" className="min-h-24 w-full rounded-lg border border-slate-300 bg-white p-3 font-normal" /></label>
        <div className="flex flex-col gap-2"><label className="text-sm font-semibold text-on-surface" htmlFor="location-photo">Location photo</label><label htmlFor="location-photo" className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-center text-sm text-on-surface-variant">{photoFile ? photoFile.name : photoPath && !clearPhoto ? 'Photo saved — choose a file to replace' : 'Choose a photo'}<span className="text-xs">PNG, JPG or WebP, up to 2 MB</span><input id="location-photo" type="file" accept="image/png,image/jpeg,image/webp" onChange={event => { setPhotoFile(event.target.files?.[0] ?? null); setClearPhoto(false) }} className="sr-only" /></label>{(selectedPhotoUrl ?? (!clearPhoto ? photoUrl : null)) ? <div className="flex flex-wrap items-center gap-3"><img src={selectedPhotoUrl ?? photoUrl ?? undefined} alt="Location preview" className="size-24 rounded-xl border border-slate-200 object-cover" /><Button variant="ghost" onClick={() => { setClearPhoto(true); setPhotoFile(null); setPhotoUrl(null) }}>Remove photo</Button></div> : null}</div>
        <div className="flex flex-col gap-2 sm:flex-row"><Button className="w-full sm:w-auto" disabled={busy || !name.trim()} onClick={() => void save()}>{busy ? 'Saving…' : editing ? 'Save location' : 'Add location'}</Button>{editing ? <Button className="w-full sm:w-auto" variant="secondary" onClick={() => start()}>Cancel</Button> : null}</div>
      </Card>
      </section>
      <section aria-label="Saved locations">
        <h2 className="mb-3 text-title-lg font-bold text-on-surface">Saved locations{!loadingLocations && !error && locations.length > 0 ? ` (${locations.length})` : ''}</h2>
          {loadingLocations ? <SkeletonRows count={2} label="Loading saved locations" /> : !locations.length && !error ?
            <EmptyState icon="location_on" title="No saved locations" description="Save a location to reuse it across Courses."
              action={<Button onClick={() => document.getElementById('location-name')?.focus()}>Enter location name</Button>} /> : null}
          <div className="stagger grid gap-2">{locations.map(location => <Card key={location.id} variant="outline" className="gap-2 p-3"><div className="flex min-w-0 items-center gap-3"><div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-sky-50 text-sky-800">{location.photo_url ? <img src={location.photo_url} alt={`${location.name} location`} className="size-full object-cover" /> : <MaterialIcon name="location_on" size={22} />}</div><div className="min-w-0 flex-1"><h3 className="truncate font-semibold text-on-surface">{location.name}</h3><p className="truncate text-sm text-on-surface-variant">{location.address || 'No address added'}</p>{location.notes ? <p className="truncate text-xs text-on-surface-variant">Access notes: {location.notes}</p> : null}</div></div><div className="flex flex-wrap items-center gap-1">{location.lat != null && location.lng != null ? <a className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-primary" href={`https://www.google.com/maps/dir/?api=1&destination=${location.lat},${location.lng}`} target="_blank" rel="noopener noreferrer">Map</a> : null}<Button size="sm" variant="secondary" onClick={() => start(location)}>Edit</Button><Button size="sm" variant="ghost" onClick={() => setConfirmRemove(location.id)} disabled={busy}>Remove</Button></div>{confirmRemove === location.id ? <div role="group" aria-label={`Confirm removing ${location.name}`} className="rounded-xl bg-slate-100 p-3"><p className="text-sm text-on-error-container">Remove {location.name}? Courses already using it keep their location text.</p><div className="mt-2 flex flex-wrap gap-2"><Button size="sm" variant="secondary" disabled={busy} onClick={() => setConfirmRemove(null)}>Keep location</Button><Button size="sm" className="bg-error text-on-error hover:bg-error/90" disabled={busy} onClick={() => void remove(location).then(() => setConfirmRemove(null))}>{busy ? 'Removing…' : 'Remove location'}</Button></div></div> : null}</Card>)}</div>
      </section>
    </div>
  </InstructorShell>
}
