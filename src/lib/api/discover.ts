import { getSupabaseClient } from '../supabase'
import { formatAppError } from '../errors'
import { placeLabel } from '../directions'
import type { LocationCard } from './schedule'
import { weekdayShort, formatTimeRange12h } from '../courseSchedule'

/** The public part of the saved location. Missing details are shown after booking. */
export interface OpenSession extends Partial<Pick<LocationCard, 'address'|'lat'|'lng'|'map_url'|'parking'|'directions'|'what_to_bring'|'city'|'neighborhood'>> {
  id:string
  day:number
  start:string
  end:string
  from:string
  until:string|null
  facilityId:string|null
  venue:string
  remaining:number
  capacity?:number
  waitlist?:boolean
}

export interface DiscoverPoint {
  lat: number
  lng: number
}

export interface DiscoverBounds {
  north: number
  south: number
  east: number
  west: number
}

export interface DiscoverLocation extends DiscoverPoint {
  id: string
  name: string
  area: string
  mapped:boolean

  ownerInstructorId?: string
}

export interface DiscoverOffering {
  name: string
  minutes: number
  price: number
  format: 'Private' | 'Group'
  ageGroup: string
  openTimes: string[]
  id:string
  slots:OpenSession[]
  description:string
  timezone:string
  locationIds:string[]
}

export interface DiscoverReview {
  id: string
  author: string
  rating: number
  text: string
}

export interface DiscoverInstructor {
  id: string
  name: string
  photoUrl?: string
  headline: string
  about: string
  teachingStyle: string
  specialties: string[]
  certifications: string[]
  offerings: DiscoverOffering[]
  reviews: DiscoverReview[]
}

export interface DiscoverCatalog {
  instructors: DiscoverInstructor[]
  locations: DiscoverLocation[]
  venues: { instructorId: string; locationId: string }[]
}

export const discoverCenter = { lat: 39.962, lng: -83.000 }
export const discoverZoom = 12

export async function fetchDiscoverCatalog(): Promise<DiscoverCatalog> {
  const {data,error}=await getSupabaseClient().rpc('discover_booking_courses')
  if(error) throw new Error(formatAppError(error))
  const catalog:DiscoverCatalog={instructors:[],locations:[],venues:[]}
  for(const row of data ?? []) {
    let teacher=catalog.instructors.find(t=>t.id===row.instructorId)
    if(!teacher) {
      teacher={id:row.instructorId,name:row.instructor || 'Instructor',headline:row.headline,about:row.about,
        teachingStyle:'',specialties:[],certifications:[],reviews:[],offerings:[]}
      catalog.instructors.push(teacher)
    }
    if(row.level && !teacher.specialties.includes(row.level)) teacher.specialties.push(row.level)
    const slots:OpenSession[]=row.slots
    const locationIds=slots.map(slot=>{
      const id=slot.facilityId || row.id
      if(!catalog.locations.some(l=>l.id===id)) catalog.locations.push({
        id,ownerInstructorId:row.instructorId,name:slot.venue || 'Location to confirm',area:placeLabel(slot.address,slot.neighborhood,slot.city),mapped:slot.lat!=null && slot.lng!=null,
        lat:slot.lat ?? discoverCenter.lat,lng:slot.lng ?? discoverCenter.lng,
      })
      if(!catalog.venues.some(v=>v.locationId===id && v.instructorId===row.instructorId))
        catalog.venues.push({locationId:id,instructorId:row.instructorId})
      return id
    })
    teacher.offerings.push({...row,format:slots.some(slot=>Number(slot.capacity)>1) ? 'Group' : 'Private',price:Number(row.price),ageGroup:row.level || '',locationIds,
      openTimes:slots.filter(slot=>slot.remaining>0).map(slot=>weekdayShort(slot.day)+' · '+formatTimeRange12h(slot.start,slot.end))})
  }
  return catalog
}

export function discoverRating(instructor: DiscoverInstructor) {
  return instructor.reviews.length
    ? instructor.reviews.reduce((sum, review) => sum + review.rating, 0) / instructor.reviews.length
    : null
}

export function locationsFor(catalog: DiscoverCatalog, instructorId: string) {
  const ids = new Set(catalog.venues.filter(link => link.instructorId === instructorId).map(link => link.locationId))
  return catalog.locations.filter(location => ids.has(location.id))
}

export function withinDiscoverBounds(point: DiscoverPoint, bounds: DiscoverBounds) {
  const width = bounds.east - bounds.west
  if (point.lat < bounds.south || point.lat > bounds.north) return false
  if (width >= 360) return true
  const wrap = (longitude: number) => ((longitude % 360) + 360) % 360
  return wrap(point.lng - bounds.west) <= wrap(width)
}

export function distanceMiles(from: DiscoverPoint, to: DiscoverPoint) {
  const radians = (degrees: number) => degrees * Math.PI / 180
  const haversine = Math.sin(radians(to.lat - from.lat) / 2) ** 2
    + Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(radians(to.lng - from.lng) / 2) ** 2
  const earthRadiusMiles = 3958.8
  return 2 * earthRadiusMiles * Math.asin(Math.sqrt(Math.min(1, haversine)))
}

export function queryDiscoverInstructors(catalog: DiscoverCatalog, {
  search: searchText, bounds, origin, selectedLocationId, format, specialty, facilityId, schedule, offset = 0, limit,
}: {
  search?: string
  bounds?: DiscoverBounds | null
  origin: DiscoverPoint
  selectedLocationId?: string | null
  format?: DiscoverOffering['format'] | ''
  specialty?: string
  facilityId?: string
  schedule?: 'weekday' | 'weekend' | ''
  offset?: number
  limit: number
}) {
  const search = (searchText ?? '').trim().toLowerCase()
  const rows = catalog.instructors.flatMap(instructor => {
    if (specialty && !instructor.specialties.includes(specialty)) return []
    const offerings = instructor.offerings.filter(offering => {
      if (format && offering.format !== format) return false
      return !schedule || offering.openTimes.some(time => {
        const weekend = /^(Sat|Sun)\b/i.test(time)
        return schedule === 'weekend' ? weekend : !weekend
      })
    })
    if (!offerings.length) return []
    const nameMatches = instructor.name.toLowerCase().includes(search)
    const offeringMatches = offerings.filter(offering => (''+offering.name+' '+offering.description).toLowerCase().includes(search))
    const locations = locationsFor(catalog, instructor.id)
      .filter(location => (!facilityId || location.id === facilityId) && (!bounds || location.mapped && withinDiscoverBounds(location, bounds)))
      .map(location => ({ ...location, miles: distanceMiles(origin, location) }))
      .sort((a, b) => a.miles - b.miles)
    const matchingLocations = nameMatches ? locations : locations.filter(
      location => `${location.name} ${location.area}`.toLowerCase().includes(search),
    )
    const visibleLocations = matchingLocations.length ? matchingLocations : offeringMatches.length ? locations : []
    if (!visibleLocations.length) return []
    const filtered=(matchingLocations.length ? offerings : offeringMatches).filter(o=>
      visibleLocations.some(l=>o.locationIds.includes(l.id) && (!selectedLocationId || selectedLocationId===l.id)))
    return filtered.length ? [{ instructor, offerings: filtered, locations:visibleLocations, nearest:visibleLocations[0] }] : []
  }).sort((a, b) => a.nearest.miles - b.nearest.miles || a.instructor.name.localeCompare(b.instructor.name))
  const pins = [...new Map(rows.flatMap(row => row.locations.map(location => [location.id, location] as const))).values()]
  const visible = selectedLocationId && pins.some(pin => pin.id === selectedLocationId) ? rows.filter(row => row.locations.some(location => location.id === selectedLocationId)) : rows
  return { rows: visible.slice(offset, offset + limit), matches: rows, pins, total: visible.length }
}

export interface DiscoveryPhotos {
  avatar: string | null
  locations: Record<string, string>
}

export async function fetchDiscoveryPhotos(instructorId: string): Promise<DiscoveryPhotos> {
  const { data, error } = await getSupabaseClient().functions.invoke('discovery-photos', { body: { instructorId } })
  if (error) throw new Error(formatAppError(error))
  return data
}
