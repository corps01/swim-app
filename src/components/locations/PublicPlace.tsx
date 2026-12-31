import type { LocationCard } from '../../lib/api/schedule'
import { directionsUrl, placeLabel } from '../../lib/directions'
import { MaterialIcon } from '../ui'

type Place = Partial<Omit<LocationCard, 'id' | 'name'>>

/** Address, map link and arrival details. A key the server left out is shown to families after booking. */
export function PublicPlace({ place }: { place: Place }) {
  const area = placeLabel(place.address, place.neighborhood, place.city)
  const point = place.lat != null && place.lng != null ? `${place.lat},${place.lng}` : null
  const map = place.map_url || directionsUrl(place.address) || directionsUrl(point)
  const details = ([['Parking', place.parking], ['Getting there', place.directions], ['What to bring', place.what_to_bring]] as const).filter(([, text]) => text)
  const later = ([['Address', place.address], ['Parking', place.parking], ['Directions', place.directions], ['What to bring', place.what_to_bring]] as const)
    .filter(([, text]) => text === undefined).map(([label], index) => index ? label.toLowerCase() : label)
  return <div className="grid min-w-0 gap-2 break-words text-sm">
    {area && <p>{area}</p>}
    {map && <a href={map} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 justify-self-start font-semibold text-sky-800 underline">
      <MaterialIcon name="directions" size={18} />Get directions</a>}
    {details.length > 0 && <dl className="grid gap-2">{details.map(([label, text]) => <div key={label}>
      <dt className="font-semibold text-slate-900">{label}</dt><dd className="whitespace-pre-line text-slate-600">{text}</dd></div>)}</dl>}
    {later.length > 0 && <p className="text-slate-600">{new Intl.ListFormat('en', { type: 'conjunction' }).format(later)} shown after booking.</p>}
  </div>
}
