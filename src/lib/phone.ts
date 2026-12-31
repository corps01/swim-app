const EXTENSION = /\s*(?:x|ext\.?|extension)\s*\d{1,6}$/i

/** Accepts what people type, such as +1 (555) 010-2233 ext. 4. */
export function isPhoneNumber(value: string): boolean {
  const main = value.trim().replace(EXTENSION, ''), digits = main.replace(/\D/g, '').length
  return /^[\d\s+().-]+$/.test(main) && digits >= 7 && digits <= 15
}

/** The number for a call or text link. An extension is left out, because a phone would dial it as part of the number. */
export function dialNumber(value: string | null | undefined): string | null {
  return value?.trim().replace(EXTENSION, '').replace(/\s/g, '') || null
}
