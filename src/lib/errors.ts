import { isNetworkError } from './network'
import { sessionQuestionLabel } from './sessionTerminology'
type SupabaseLikeError = {
  message?: string
  hint?: string
  details?: string
  code?: string
}

export function throwIfSupabaseError(error: unknown): void {
  if (error) {
    throw new Error(formatAppError(error))
  }
}

export function formatAppError(err: unknown): string {
  // Preserve schema identifiers while updating human-readable server messages.
  return sessionQuestionLabel(formatRawAppError(err)).replace(/(?<![\w/-])(classes|class)(?![\w/-])/gi, (word) => {
    const course = word.toLowerCase() === 'classes' ? 'courses' : 'course'
    if (word === word.toUpperCase()) return course.toUpperCase()
    return word[0] === word[0].toUpperCase() ? course[0].toUpperCase() + course.slice(1) : course
  })
}

function formatRawAppError(err: unknown): string {
  if (isNetworkError(err)) return 'Couldn’t connect. Check your connection and try again.'
  if (typeof err === 'string' && err.trim()) return err.trim()

  if (err instanceof Error && err.message.trim()) {
    return enrichMessage(err.message, err as SupabaseLikeError)
  }

  if (err && typeof err === 'object') {
    const e = err as SupabaseLikeError
    const parts = [e.message, e.hint, e.details].filter(
      (part): part is string => typeof part === 'string' && part.trim().length > 0,
    )
    if (parts.length > 0) {
      return enrichMessage(parts.join(' — '), e)
    }
  }

  return 'Something went wrong. Please try again.'
}

const NOT_AVAILABLE = 'This feature isn’t available right now. Please try again later.'
const NO_ACCESS = 'You don’t have access to do that. Sign out and back in, then try again.'

/** Setup and permission diagnostics go to the console; people see what they can act on. */
function enrichMessage(message: string, err: SupabaseLikeError): string {
  const lower = message.toLowerCase()
  if (['42P01', '42703', 'PGRST202', 'PGRST204', 'PGRST205'].includes(err.code ?? '') || lower.includes('schema cache') || lower.includes('docs/sql/')) {
    console.error('Backend setup problem:', err.code ?? '', message)
    return NOT_AVAILABLE
  }
  if (lower.includes('permission denied') || lower.includes('row-level security') || lower.includes('row level security')) {
    console.error('Backend access problem:', err.code ?? '', message)
    return NO_ACCESS
  }
  return message
}

/** Keep database and migration diagnostics out of family-facing error messages. */
export function parentErrorMessage(message: string | null | undefined): string {
  if (!message) return ''
  const technicalDetail = /docs\/sql\/|\b(?:PGRST\d+|SQLSTATE)\b|\b(?:public|auth|storage)\.[a-z_]+\b|\b[a-z][a-z\d]*_[a-z\d_]+\b|\b(?:row.level security|schema cache|foreign key constraint|duplicate key|invalid input syntax|permission denied|relation .+ does not exist)\b/i
  return technicalDetail.test(message) ? 'We couldn’t complete that request. Please try again.' : message
}
