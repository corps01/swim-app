import type { MapCoordinates } from '../components/maps/ReferenceMap'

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

/** Sends only the typed address to the map lookup. */
export async function geocodeAddress(address: string): Promise<MapCoordinates | null> {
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
