import type { LocationCard } from '../../../lib/api/schedule'
import { directionsUrl, placeLabel } from '../../../lib/directions'
import { MaterialIcon } from '../../ui'
import { ActionLink } from '../../ui/ActionLink'

const notes = [['parking', 'Parking'], ['directions', 'Finding the entrance'], ['what_to_bring', 'What to bring']] as const

/** Where a Session is, with whatever the instructor shares at this stage. */
export function PlaceDetails({ place, location, address }: { place: string | null; location: Partial<LocationCard> | null; address?: string | null }) {
  const street = location?.address ?? address
  const link = location?.map_url || directionsUrl(street)
  return <div className="grid min-w-0 gap-3 break-words text-sm">
    <div>
      <p className="font-semibold text-on-surface">{place || 'Location to be confirmed'}</p>
      {street && <p className="text-on-surface-variant">{placeLabel(street)}</p>}
    </div>
    {link && <ActionLink href={link} target="_blank" rel="noopener noreferrer" className="justify-self-start"><MaterialIcon name="directions" size={18} />Get directions</ActionLink>}
    {notes.some(([key]) => location?.[key]) && <dl className="grid gap-3">
      {notes.map(([key, label]) => location?.[key] && <div key={key}><dt className="font-semibold">{label}</dt>
        <dd className="whitespace-pre-line text-on-surface-variant">{location[key]}</dd></div>)}
    </dl>}
  </div>
}
