const SIGNED_KEY = 'splashpass:questionnaire-signed'

export type SignedNotice = 'check-in' | 'form'

export const signedNoticeText: Record<SignedNotice, string> = {
  'check-in': 'Daily check-in saved.',
  form: 'Form signed.',
}

export function markQuestionnaireSigned(kind: SignedNotice) {
  try {
    sessionStorage.setItem(SIGNED_KEY, kind)
  } catch {
    /* Private mode can block storage; the form still saved. */
  }
}

export function readSignedNotice(): string | null {
  try {
    const kind = sessionStorage.getItem(SIGNED_KEY)
    return kind === 'form' || kind === 'check-in' ? signedNoticeText[kind] : null
  } catch {
    return null
  }
}

export function clearSignedNotice() {
  try {
    sessionStorage.removeItem(SIGNED_KEY)
  } catch {
    /* Nothing was stored. */
  }
}
