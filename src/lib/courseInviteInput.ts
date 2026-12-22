import { clockFromSlotParam } from './courseSchedule'

export function completeInviteCode(raw: string | null): string {
  const code = raw?.replace(/[\s-]/g, '') ?? ''
  return /^[a-zA-Z0-9]{6}$/.test(code) ? code.toUpperCase() : ''
}

/** Extract only enrollment data. Never follow a pasted URL or carry its other parameters. */
export function parseCourseInviteInput(raw: string) {
  const text = raw.trim()
  const plain = completeInviteCode(text)
  if (plain) return { code: plain, slot: null }
  if (!/^https?:\/\//i.test(text)) return null
  try {
    const { searchParams } = new URL(text)
    return parseInviteParams(searchParams)
  } catch {
    return null
  }
}

export function parseInviteParams(params: URLSearchParams) {
  if (params.getAll('invite').length !== 1 || params.getAll('slot').length > 1) return null
  const code = completeInviteCode(params.get('invite'))
  const slot = clockFromSlotParam(params.get('slot'))
  if (!code || (params.has('slot') && !slot)) return null
  return { code, slot }
}
