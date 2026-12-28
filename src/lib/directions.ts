/** Google Maps search for a teaching address. Works in browsers and opens the app on phones. */
export function directionsUrl(place: string | null | undefined): string | null {
  const query = place?.trim()
  if (query === 'Location not set') return null
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : null
}
