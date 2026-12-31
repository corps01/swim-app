import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AlertMessage, Button, Input, SectionCard } from '../ui'
import { CheckboxField } from '../ui/CheckboxField'
import { SkeletonRows } from '../ui/LoadingSkeleton'
import { TextArea } from '../ui/TextArea'
import { ReferenceMap, type MapCoordinates } from '../maps/ReferenceMap'
import { useUnsavedWarning } from './useUnsavedWarning'
import { fetchLocationAccess, fetchPublicCourseNames, removeInstructorLocationPhoto, saveInstructorLocation, saveLocationAccess, uploadInstructorLocationPhoto, type BookedOnlyField, type InstructorLocation, type LocationAccess } from '../../lib/api/instructorLocations'
import { formatAppError } from '../../lib/errors'
import { geocodeAddress } from '../../lib/geocode'
import { hoursLabel } from '../../lib/scheduleText'

const bookedOnlyFields: [BookedOnlyField, string][] = [['address', 'Address and map'], ['parking', 'Parking'], ['directions', 'Directions'], ['what_to_bring', 'What to bring']]
const releaseHours = [0, 1, 2, 4, 12, 24, 48, 72, 168]

/** Adds or edits one saved location. Entry details stay in this component's memory only. */
export function LocationForm({ instructorId, location, onSaved, onCancel, onDirty }: {
  instructorId: string
  location?: InstructorLocation
  onSaved: (saved: InstructorLocation) => void
  onCancel: () => void
  onDirty: (dirty: boolean) => void
}) {
  const [id] = useState(() => location?.id ?? crypto.randomUUID())
  const [values, setValues] = useState({
    name: location?.name ?? '', address: location?.address ?? '', city: location?.city ?? '', map_url: location?.map_url ?? '',
    parking: location?.parking ?? '', directions: location?.directions ?? '', what_to_bring: location?.what_to_bring ?? '',
    booked_only: location?.booked_only ?? [], is_public: location?.is_public ?? false,
  })
  const [point, setPoint] = useState({ lat: location?.lat == null ? '' : String(location.lat), lng: location?.lng == null ? '' : String(location.lng) })
  const [access, setAccess] = useState<LocationAccess | null>(location ? null : { gate_code: null, entry_instructions: null, release_hours: 24 })
  const [accessState, setAccessState] = useState<'idle' | 'loading' | 'changed'>('idle')
  const [accessError, setAccessError] = useState('')
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null)
  const [photoRemoved, setPhotoRemoved] = useState(false)
  const [locating, setLocating] = useState(false)
  const [lookup, setLookup] = useState('')
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const [located, setLocated] = useState(() => [location?.address, location?.city].filter(Boolean).join(', '))
  /** The address the pin was chosen for. */
  const [pinQuery, setPinQuery] = useState<string | null>(located)
  const heading = useRef<HTMLHeadingElement>(null)
  const [publicCourses, setPublicCourses] = useState<string[]>([])
  const wasPublic = location?.is_public ?? false
  useEffect(() => { if (wasPublic) void fetchPublicCourseNames(id).then(setPublicCourses).catch(() => {}) }, [id, wasPublic])
  useUnsavedWarning(dirty)
  useEffect(() => { onDirty(dirty); return () => onDirty(false) }, [dirty, onDirty])
  useEffect(() => { heading.current?.focus({ preventScroll: true }); window.scrollTo(0, 0) }, [])
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])

  function change(patch: Partial<typeof values>) { setDirty(true); setValues(current => ({ ...current, ...patch })) }
  function changeAccess(patch: Partial<LocationAccess>) {
    setDirty(true)
    setAccessState('changed')
    setAccess(current => current && { ...current, ...patch })
  }
  // A pin set by hand belongs to the address typed so far. Set before any address, it fits whichever comes next.
  function place(next: MapCoordinates) { setDirty(true); setPinQuery(query || null); setPoint({ lat: next.lat.toFixed(6), lng: next.lng.toFixed(6) }) }

  const query = [values.address, values.city].map(part => part.trim()).filter(Boolean).join(', ')
  const lat = Number(point.lat), lng = Number(point.lng)
  const hasPoint = point.lat.trim() !== '' && point.lng.trim() !== ''
  const coordinates = hasPoint && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null
  const photoUrl = photo?.url ?? (photoRemoved ? null : location?.photo_url ?? null)

  async function locate() {
    if (!values.address.trim() || locating || query === located) return
    setLocating(true)
    setLookup('Looking up address…')
    try {
      const found = await geocodeAddress(query)
      if (found) { place(found); setLocated(query) }
      setLookup(found ? 'Pin placed. Move it if the entrance is somewhere else.' : 'Address not found. Place the pin on the map instead.')
    } catch (err) { setLookup(formatAppError(err)) } finally { setLocating(false) }
  }

  async function showAccess() {
    setAccessState('loading')
    setAccessError('')
    try { setAccess(await fetchLocationAccess(id)) } catch (err) { setAccessError(formatAppError(err)) }
    setAccessState('idle')
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (lock.current) return
    if (!values.name.trim()) return setError('Enter a location name.')
    if ((point.lat.trim() || point.lng.trim()) && !coordinates) return setError('Enter a latitude from -90 to 90 and a longitude from -180 to 180, or clear both.')
    if (values.map_url.trim() && !/^https:\/\/\S+$/.test(values.map_url.trim())) return setError('Enter a map link that starts with https://')
    lock.current = true
    setBusy(true)
    setError('')
    try {
      let pin = coordinates
      // A new address with the old pin would put the course at the old place.
      if (pinQuery !== null && query !== pinQuery) {
        pin = values.address.trim() ? await geocodeAddress(query).catch(() => null) : null
        setPinQuery(query)
        if (pin) { place(pin); setLocated(query) }
        else if (coordinates) {
          setPoint({ lat: '', lng: '' })
          setError('The new address was not found on the map, so its old pin was removed. Place a pin, or save again without one.')
          return
        }
      }
      const photo_path = photo ? await uploadInstructorLocationPhoto(instructorId, id, photo.file) : photoRemoved ? null : location?.photo_path ?? null
      const saved = await saveInstructorLocation({ ...values, id, instructor_id: instructorId, lat: pin?.lat ?? null, lng: pin?.lng ?? null, photo_path })
      if (access && accessState === 'changed') await saveLocationAccess(id, access)
      if (location?.photo_path && location.photo_path !== photo_path) await removeInstructorLocationPhoto(location.photo_path).catch(() => {})
      setDirty(false)
      onDirty(false)
      onSaved(saved)
    } catch (err) { setError(formatAppError(err)) } finally { lock.current = false; setBusy(false) }
  }

  return <form onSubmit={event => void save(event)} noValidate className="min-w-0">
    <fieldset disabled={busy} className="flex min-w-0 flex-col gap-6">
      <h2 ref={heading} tabIndex={-1} className="text-lg font-bold outline-none">{location ? `Edit ${location.name}` : 'Add location'}</h2>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <Input id="location-name" className="sm:col-span-2" label="Location name" required maxLength={120} value={values.name} onChange={e => change({ name: e.target.value })} />
        <Input label="Address" value={values.address} autoComplete="off" onChange={e => { change({ address: e.target.value }); setLookup('') }} />
        <Input label="City" value={values.city} autoComplete="off" onChange={e => { change({ city: e.target.value }); setLookup('') }} />
        <Input className="sm:col-span-2" label="Map link (optional)" type="url" inputMode="url" maxLength={500} placeholder="https://" value={values.map_url} onChange={e => change({ map_url: e.target.value })} />
      </div>
      <SectionCard title="Map pin" action={<Button type="button" size="sm" variant="secondary" disabled={!values.address.trim() || locating || query === located} onClick={() => void locate()}>{locating ? 'Finding…' : 'Find address'}</Button>}>
        <div className="grid min-w-0 gap-3">
          <ReferenceMap mode="picker" value={coordinates} onChange={place} headerLabel="Map pin" activeLocation={coordinates ? { ...coordinates, imageUrl: photoUrl, label: values.name } : null} />
          {lookup && <p role="status" className="text-sm text-slate-600">{lookup}</p>}
          <div className="grid grid-cols-2 gap-3">
            <Input label="Latitude" inputMode="text" value={point.lat} onChange={e => { setDirty(true); setPinQuery(query || null); setPoint({ ...point, lat: e.target.value }) }} />
            <Input label="Longitude" inputMode="text" value={point.lng} onChange={e => { setDirty(true); setPinQuery(query || null); setPoint({ ...point, lng: e.target.value }) }} />
          </div>
        </div>
      </SectionCard>
      <SectionCard title="Arrival details">
        <div className="grid min-w-0 gap-4">
          <TextArea label="Parking" rows={2} maxLength={1000} value={values.parking} onChange={e => change({ parking: e.target.value })} />
          <TextArea label="Directions" rows={3} maxLength={1000} value={values.directions} onChange={e => change({ directions: e.target.value })} />
          <TextArea label="What to bring" rows={2} maxLength={1000} value={values.what_to_bring} onChange={e => change({ what_to_bring: e.target.value })} />
        </div>
      </SectionCard>
      <SectionCard title="Who can see it">
        <CheckboxField checked={values.is_public} onChange={is_public => change({ is_public })}>Show this location on my public pages</CheckboxField>
        {!values.is_public && publicCourses.length > 0 && <p role="status" className="rounded-xl bg-slate-100 p-3 text-sm text-slate-900">Families will not be able to find or book {publicCourses.length > 3 ? `${publicCourses.length} courses` : new Intl.ListFormat('en').format(publicCourses)} while this is off.</p>}
        <fieldset className="mt-3 min-w-0"><legend className="text-sm font-semibold text-slate-900">Show only after booking</legend>
          <div className="mt-1 grid sm:grid-cols-2">{bookedOnlyFields.map(([field, label]) => <CheckboxField key={field} checked={values.booked_only.includes(field)}
            onChange={on => change({ booked_only: on ? [...values.booked_only, field] : values.booked_only.filter(item => item !== field) })}>{label}</CheckboxField>)}</div>
        </fieldset>
      </SectionCard>
      <SectionCard title="Private entry details" description="Families with a Session here see these after signing in, from the release time until the Session ends.">
        {accessError && <AlertMessage className="mb-3">{accessError}</AlertMessage>}
        {access ? <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <Input label="Gate code" autoComplete="off" spellCheck={false} maxLength={100} value={access.gate_code ?? ''} onChange={e => changeAccess({ gate_code: e.target.value })} />
          <label className="grid content-start gap-1.5 text-label-md text-on-surface">Release before each Session
            <select className="h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-body-md" value={access.release_hours} onChange={e => changeAccess({ release_hours: Number(e.target.value) })}>
              {[...new Set([...releaseHours, access.release_hours])].sort((a, b) => a - b).map(hours => <option key={hours} value={hours}>{hours ? hoursLabel(hours) : 'When it starts'}</option>)}
            </select></label>
          <TextArea className="sm:col-span-2" label="Entry instructions" autoComplete="off" rows={3} maxLength={2000} value={access.entry_instructions ?? ''} onChange={e => changeAccess({ entry_instructions: e.target.value })} />
        </div> : accessState === 'loading' ? <SkeletonRows count={1} label="Loading entry details" />
          : <Button type="button" variant="secondary" onClick={() => void showAccess()}>{accessError ? 'Retry' : 'Show and edit entry details'}</Button>}
      </SectionCard>
      <SectionCard title="Photo">
        <div className="flex flex-wrap items-center gap-3">
          {photoUrl && <img src={photoUrl} alt={`${values.name || 'Location'} preview`} className="size-24 rounded-xl object-cover" />}
          <label className="flex min-h-11 cursor-pointer items-center rounded-lg bg-slate-100 px-4 text-sm font-semibold focus-within:outline focus-within:outline-2 focus-within:outline-primary">
            {photoUrl ? 'Replace photo' : 'Choose photo'}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={event => {
              const file = event.target.files?.[0]
              if (file) { setDirty(true); setPhotoRemoved(false); setPhoto({ file, url: URL.createObjectURL(file) }) }
              event.target.value = ''
            }} /></label>
          {photoUrl && <Button type="button" variant="ghost" onClick={() => { setDirty(true); setPhoto(null); setPhotoRemoved(true) }}>Remove photo</Button>}
          <span className="text-xs text-slate-600">PNG, JPG or WebP, up to 2 MB</span>
        </div>
      </SectionCard>
      {error && <AlertMessage>{error}</AlertMessage>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : location ? 'Save location' : 'Add location'}</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </fieldset>
  </form>
}
