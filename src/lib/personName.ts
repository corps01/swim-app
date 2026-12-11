/** Compact display name for dense lists: "Maria Lopez" becomes "Maria L.". */
export function formatFirstNameLastInitial(firstName?: string | null, lastName?: string | null): string {
  const first = firstName?.trim() ?? ''
  const lastInitial = lastName?.trim().charAt(0).toLocaleUpperCase() ?? ''
  if (!first) return lastInitial ? `${lastInitial}.` : 'Unknown student'
  return lastInitial ? `${first} ${lastInitial}.` : first
}
