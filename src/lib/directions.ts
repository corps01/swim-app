/** Google Maps search for a teaching address. Works in browsers and opens the app on phones. */
export function directionsUrl(place: string | null | undefined): string | null {
  const query = place?.trim()
  if (query === 'Location not set') return null
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : null
}

/** Joins place parts and drops a repeat, so "120 Harbor St, Chicago, IL" + "Chicago" names the city once. */
export function placeLabel(...parts: (string | null | undefined)[]): string {
  const seen = new Set<string>()
  return parts.flatMap(part => (part ?? '').split(',')).map(part => part.trim())
    .filter(part => part && !seen.has(part.toLowerCase()) && seen.add(part.toLowerCase())).join(', ')
}
