export function profileInitials(name?: string, firstName?: string, lastName?: string): string {
  const first = firstName?.trim()
  const last = lastName?.trim()
  if (first || last) {
    return `${first?.charAt(0) ?? ''}${last?.charAt(0) ?? ''}`.toUpperCase() || '?'
  }
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  const letters = parts.slice(0, 2).map((part) => part.charAt(0).toUpperCase())
  return letters.join('') || '?'
}
